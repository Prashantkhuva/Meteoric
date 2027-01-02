import 'dart:async';
import 'dart:convert';
import 'dart:io' show SocketException;

import 'package:flutter/foundation.dart'
    show Uint8List, debugPrint, kReleaseMode, visibleForTesting;

import 'package:http/http.dart' as http;

import 'app_logs.dart';
import 'data_cache.dart';
import 'error_reporter.dart';
import 'supabase.dart';
import 'config.dart';

/// Thin JSON client for the Meteoric admin API layer
/// (`app/api/admin/*` on the website). Authenticates with the Supabase
/// session's access token as a Bearer token.
class ApiException implements Exception {
  ApiException(this.message, {this.status = 400, this.data});

  /// Network-level failure — no internet, DNS failure or timeout.
  factory ApiException.offline([String message = 'No internet connection']) =>
      ApiException(message, status: 0);

  final String message;
  final int status;

  /// Full JSON body of a failed response, e.g. `existingClientId`.
  final Map<String, dynamic>? data;

  bool get isOffline => status == 0;
  bool get isAuthError => status == 401;
  bool get isForbidden => status == 403;
  bool get isServerError => status >= 500;

  /// Short, human-friendly headline for error views.
  String get title {
    if (isOffline) return "You're offline";
    if (isAuthError) return 'Session expired';
    if (isForbidden) return 'Not permitted';
    if (isServerError) return 'Server unavailable';
    return 'Something went wrong';
  }

  @override
  String toString() => message;
}

class ApiClient {
  static final ApiClient instance = ApiClient._();

  ApiClient._();

  /// One keep-alive connection pool for every call. Top-level http.get/post
  /// opened a fresh TCP + TLS handshake per request, adding latency to each.
  final http.Client _http = http.Client();

  /// Endpoint of the in-flight request — attached to error reports so the
  /// Linear issue says which call failed, not just which screen.
  String? _lastEndpoint;

  String get _base => AppConfig.apiBaseUrl;

  /// Supabase project ref from the URL (e.g. `abc123` in
  /// `https://abc123.supabase.co`) — used for the session cookie name.
  String? get _projectRef {
    final url = AppConfig.supabaseUrl
        .replaceFirst('https://', '')
        .replaceFirst('http://', '');
    return url.split('.').first;
  }

  Map<String, String> _headers() {
    final token = AuthService.accessToken;
    if (token == null) {
      throw ApiException('Not authenticated', status: 401);
    }
    final headers = {
      'Authorization': 'Bearer $token',
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    final ref = _projectRef;
    final session = AuthService.instance.auth.currentSession;
    if (ref != null && ref.isNotEmpty && session != null) {
      headers['Cookie'] =
          'sb-$ref-auth-token=base64-${base64Url.encode(utf8.encode(jsonEncode(session.toJson())))}';
    }
    return headers;
  }

  /// Sends the request; on a 401 the session is refreshed once and the
  /// request retried with the new access token. Network-level failures
  /// (offline, DNS, timeout) are normalised into [ApiException] with
  /// status `0` so screens can show a dedicated offline state.
  Future<http.Response> _send(Future<http.Response> Function() request) async {
    // Captured now: concurrent requests overwrite _lastEndpoint while this waits.
    final label = _lastEndpoint ?? '';
    final watch = Stopwatch()..start();
    try {
      return await _sendInner(request);
    } finally {
      final line = '$label ${watch.elapsedMilliseconds}ms';
      AppLogs.log('api', line);
      if (!kReleaseMode) debugPrint('[api] $line');
    }
  }

  Future<http.Response> _sendInner(
    Future<http.Response> Function() request,
  ) async {
    http.Response res;
    try {
      res = await request();
    } on ApiException {
      rethrow;
    } on SocketException {
      throw ApiException.offline();
    } on TimeoutException {
      throw ApiException.offline('Request timed out');
    } on http.ClientException {
      throw ApiException.offline();
    }
    if (res.statusCode == 401 && AuthService.isSignedIn) {
      if (await AuthService.refreshSession()) {
        try {
          res = await request();
        } on SocketException {
          throw ApiException.offline();
        } on TimeoutException {
          throw ApiException.offline('Request timed out');
        } on http.ClientException {
          throw ApiException.offline();
        }
      }
    }
    return res;
  }

  Future<Map<String, dynamic>> _post(
    String path,
    Map<String, dynamic> body, {
    Set<int> quietStatuses = const {},
  }) async {
    _lastEndpoint = 'POST $path ${body['action'] ?? ''}'.trimRight();
    AppLogs.log('api', '→ POST $path');
    final res = await _send(
      () => _http
          .post(
            Uri.parse('$_base$path'),
            headers: _headers(),
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 30)),
    );
    AppLogs.log('api', '← ${res.statusCode} POST $path');
    final decoded = _decode(res, quietStatuses: quietStatuses);
    final stale = staleAfter(path, body['action'] as String?);
    if (stale.isNotEmpty) DataCache.instance.markStale(stale);
    return decoded;
  }

  /// Actions that only read.
  static const _reads = {
    'list',
    'get',
    'simple',
    'global',
    'latest_for_leads',
    'latest_for_lead',
    'summary',
    'rollups',
    'needs_move',
    'pricing',
    'share-token',
    'draft',
    'signature_status',
    'signature_preview',
    'recipients',
    'sent',
    'list-with-roles',
  };

  /// Cached data a successful POST makes outdated. Sales records feed each
  /// other (a payment moves a project, a lead becomes a client), so a write to
  /// one refreshes them all.
  @visibleForTesting
  static List<String> staleAfter(String path, String? action) {
    if (action == null || _reads.contains(action)) return const [];
    return switch (path.split('/').last) {
      'leads' ||
      'clients' ||
      'proposals' ||
      'invoices' ||
      'projects' ||
      'contracts' ||
      'bookings' => const [
        'leads_',
        'clients_',
        'proposals_',
        'invoices_',
        'projects_',
        'bookings',
        'overview',
        'home_followups',
        'needs_move',
      ],
      'reviews' => const ['reviews_'],
      'email' => const ['email_sent_'],
      'bank-accounts' => const ['bank_accounts'],
      _ => const [],
    };
  }

  Future<Map<String, dynamic>> _get(String path) async {
    _lastEndpoint = 'GET $path';
    AppLogs.log('api', '→ GET $path');
    final res = await _send(
      () => _http
          .get(Uri.parse('$_base$path'), headers: _headers())
          .timeout(const Duration(seconds: 30)),
    );
    AppLogs.log('api', '← ${res.statusCode} GET $path');
    return _decode(res);
  }

  Future<Map<String, dynamic>> _patch(
    String path,
    Map<String, dynamic> body,
  ) async {
    _lastEndpoint = 'PATCH $path';
    AppLogs.log('api', '→ PATCH $path');
    final res = await _send(
      () => _http
          .patch(
            Uri.parse('$_base$path'),
            headers: _headers(),
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 30)),
    );
    AppLogs.log('api', '← ${res.statusCode} PATCH $path');
    return _decode(res);
  }

  Map<String, dynamic> _decode(
    http.Response res, {
    Set<int> quietStatuses = const {},
  }) {
    Map<String, dynamic> body;
    try {
      body = jsonDecode(res.body) as Map<String, dynamic>;
    } catch (_) {
      final message = res.statusCode >= 500
          ? 'The server is having trouble right now. Please try again shortly.'
          : 'Unexpected server response (${res.statusCode})';
      if (res.statusCode != 401 &&
          res.statusCode != 403 &&
          !quietStatuses.contains(res.statusCode)) {
        ErrorReporter.report(
          'API $message',
          StackTrace.current,
          screen: ErrorRouteObserver.currentScreen,
          endpoint: _lastEndpoint,
        );
      }
      throw ApiException(message, status: res.statusCode);
    }
    if (res.statusCode == 401) {
      throw ApiException(body['error'] ?? 'Session expired', status: 401);
    }
    if (body.containsKey('error')) {
      final message = body['error'] as String;
      if (isReportableFault(res.statusCode, message, quietStatuses)) {
        ErrorReporter.report(
          'API $message',
          StackTrace.current,
          screen: ErrorRouteObserver.currentScreen,
          endpoint: _lastEndpoint,
        );
      }
      throw ApiException(message, status: res.statusCode, data: body);
    }
    return body;
  }

  /// Whether a failed response should be reported as a bug. [quietStatuses]
  /// are statuses the caller expects (e.g. the lead search kill switch's 503).
  @visibleForTesting
  static bool isReportableFault(
    int status,
    String message,
    Set<int> quietStatuses,
  ) => !quietStatuses.contains(status) && _isServerFault(status, message);

  /// True when an API error looks like a server-side bug worth a Linear
  /// issue — as opposed to auth, offline, or expected validation failures.
  static bool _isServerFault(int status, String message) {
    if (status == 401 || status == 403 || status >= 500) return status >= 500;
    final m = message.toLowerCase();
    const serverSignals = [
      'column',
      'schema',
      'constraint',
      'relation',
      'violat',
      'duplicate key',
      'pgrst',
      'internal',
      'unexpected server response',
      'having trouble',
    ];
    return serverSignals.any(m.contains);
  }

  // ── Leads ────────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> leadsList(Map<String, dynamic> params) =>
      _post('/api/admin/leads', {'action': 'list', ...params});

  /// One lead by id (data is null when it no longer exists).
  Future<Map<String, dynamic>> leadGet(int id) =>
      _post('/api/admin/leads', {'action': 'get', 'id': id});

  Future<Map<String, dynamic>> leadsSimple() =>
      _post('/api/admin/leads', {'action': 'simple'});

  Future<Map<String, dynamic>> leadAdd(Map<String, dynamic> data) =>
      _post('/api/admin/leads', {'action': 'add', ...data});

  Future<Map<String, dynamic>> leadUpdate(Map<String, dynamic> data) =>
      _post('/api/admin/leads', {'action': 'update', ...data});

  Future<Map<String, dynamic>> leadStatus(int id, String status) => _post(
    '/api/admin/leads',
    {'action': 'status', 'id': id, 'status': status},
  );

  Future<Map<String, dynamic>> leadFollowUp(
    int id,
    String status, {
    String? date,
  }) => _post('/api/admin/leads', {
    'action': 'followup',
    'id': id,
    'follow_up_status': status,
    'follow_up_at': ?date,
  });

  Future<Map<String, dynamic>> leadConvert(int id) =>
      _post('/api/admin/leads', {'action': 'convert', 'id': id});

  Future<Map<String, dynamic>> leadDelete(int id) =>
      _post('/api/admin/leads', {'action': 'delete', 'id': id});

  Future<Map<String, dynamic>> leadsImport(List<Map<String, dynamic>> rows) =>
      _post('/api/admin/leads', {'action': 'import', 'rows': rows});

  // ── Global search ─────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> globalSearch(String query) =>
      _post('/api/admin/search', {'action': 'global', 'query': query});

  // ── Lead search (Phase 1 API, app/api/admin/lead-search) ──────────────
  Future<Map<String, dynamic>> leadSearchUsage() =>
      _get('/api/admin/lead-search/usage');

  Future<Map<String, dynamic>> leadSearchJobs() =>
      _get('/api/admin/lead-search/jobs');

  // 503 is the kill switch or an unreadable budget: expected, so not reported.
  Future<Map<String, dynamic>> leadSearchCreateJob(Map<String, dynamic> body) =>
      _post('/api/admin/lead-search/jobs', body, quietStatuses: const {503});

  Future<Map<String, dynamic>> leadSearchCities(String q) =>
      _get('/api/admin/lead-search/cities?q=${Uri.encodeQueryComponent(q)}');

  Future<Map<String, dynamic>> leadSearchCategories(String q) => _get(
    '/api/admin/lead-search/categories?q=${Uri.encodeQueryComponent(q)}',
  );

  // ── Decisions ─────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> decisionsLatestForLeads(List<int> ids) =>
      _post('/api/admin/decisions', {'action': 'latest_for_leads', 'ids': ids});

  Future<Map<String, dynamic>> decisionLatestForLead(int id) =>
      _post('/api/admin/decisions', {'action': 'latest_for_lead', 'id': id});

  Future<Map<String, dynamic>> decisionReview(
    int id,
    String verdict, {
    String? verdictReason,
  }) => _post('/api/admin/decisions', {
    'action': 'review',
    'id': id,
    'verdict': verdict,
    'verdict_reason': ?verdictReason,
  });

  // ── Clients ─────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> clientsList(Map<String, dynamic> params) =>
      _post('/api/admin/clients', {'action': 'list', ...params});

  Future<Map<String, dynamic>> clientsSimple() =>
      _post('/api/admin/clients', {'action': 'simple'});

  Future<Map<String, dynamic>> clientAdd(Map<String, dynamic> data) =>
      _post('/api/admin/clients', {'action': 'add', ...data});

  Future<Map<String, dynamic>> clientUpdate(Map<String, dynamic> data) =>
      _post('/api/admin/clients', {'action': 'update', ...data});

  Future<Map<String, dynamic>> clientChecklistToggle(int id, bool done) =>
      _post('/api/admin/clients', {
        'action': 'checklist_toggle',
        'id': id,
        'done': done,
      });

  Future<Map<String, dynamic>> clientStatus(int id, String status) => _post(
    '/api/admin/clients',
    {'action': 'status', 'id': id, 'status': status},
  );

  /// This client's invoices and projects, newest first.
  Future<Map<String, dynamic>> clientSummary(int id) =>
      _post('/api/admin/clients', {'action': 'summary', 'id': id});

  /// Journey roll-up (done / total, whose move, next step) per client id, for the list rows.
  Future<Map<String, dynamic>> clientRollups(List<int> ids) =>
      _post('/api/admin/clients', {'action': 'rollups', 'ids': ids});

  /// Every open step across all clients, your moves first: {items, you, waiting}.
  Future<Map<String, dynamic>> needsMove() =>
      _post('/api/admin/clients', {'action': 'needs_move'});

  Future<Map<String, dynamic>> clientDelete(int id) =>
      _post('/api/admin/clients', {'action': 'delete', 'id': id});

  // ── Proposals ───────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> proposalsList(Map<String, dynamic> params) =>
      _post('/api/admin/proposals', {'action': 'list', ...params});

  Future<Map<String, dynamic>> proposalGet(int id) =>
      _post('/api/admin/proposals', {'action': 'get', 'id': id});

  Future<Map<String, dynamic>> proposalCreate(Map<String, dynamic> data) =>
      _post('/api/admin/proposals', {'action': 'create', ...data});

  Future<Map<String, dynamic>> proposalUpdate(Map<String, dynamic> data) =>
      _post('/api/admin/proposals', {'action': 'update', ...data});

  Future<Map<String, dynamic>> proposalDelete(int id) =>
      _post('/api/admin/proposals', {'action': 'delete', 'id': id});

  Future<Map<String, dynamic>> proposalDraft(int leadId) =>
      _post('/api/admin/proposals', {'action': 'draft', 'leadId': leadId});

  Future<Map<String, dynamic>> proposalSend(int id) =>
      _post('/api/admin/proposals', {'action': 'send', 'id': id});

  Future<Map<String, dynamic>> proposalStatus(int id, String status) => _post(
    '/api/admin/proposals',
    {'action': 'status', 'id': id, 'status': status},
  );

  Future<Map<String, dynamic>> proposalShareToken(int id) =>
      _post('/api/admin/proposals', {'action': 'share-token', 'id': id});

  Future<Map<String, dynamic>> proposalPricing(int id) =>
      _post('/api/admin/proposals', {'action': 'pricing', 'id': id});

  // ── Invoices ────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> invoicesList(Map<String, dynamic> params) =>
      _post('/api/admin/invoices', {'action': 'list', ...params});

  Future<Map<String, dynamic>> invoiceGet(int id) =>
      _post('/api/admin/invoices', {'action': 'get', 'id': id});

  Future<Map<String, dynamic>> invoiceCreate(Map<String, dynamic> data) =>
      _post('/api/admin/invoices', {'action': 'create', ...data});

  Future<Map<String, dynamic>> invoiceUpdate(Map<String, dynamic> data) =>
      _post('/api/admin/invoices', {'action': 'update', ...data});

  Future<Map<String, dynamic>> invoiceDelete(int id) =>
      _post('/api/admin/invoices', {'action': 'delete', 'id': id});

  Future<Map<String, dynamic>> invoiceSend(int id) =>
      _post('/api/admin/invoices', {'action': 'send', 'id': id});

  Future<Map<String, dynamic>> invoiceMarkPaid(int id, String paidAt) => _post(
    '/api/admin/invoices',
    {'action': 'paid', 'id': id, 'paidAt': paidAt},
  );

  /// Server-rendered document PDF: `invoice` or `receipt` (invoice id,
  /// latest payment unless [payment] is given), or `agreement`, `welcome`,
  /// `acceptance` (project id).
  Future<Uint8List> documentPdf(String type, int id, {int? payment}) async {
    final path =
        '/api/documents/$type/$id${payment != null ? '?payment=$payment' : ''}';
    _lastEndpoint = 'GET $path';
    AppLogs.log('api', '→ GET $path');
    final res = await _send(
      () => _http
          .get(
            Uri.parse('$_base$path'),
            headers: {..._headers(), 'Accept': 'application/pdf'},
          )
          .timeout(const Duration(seconds: 45)),
    );
    AppLogs.log('api', '← ${res.statusCode} GET $path');
    final isPdf =
        res.headers['content-type']?.contains('application/pdf') ?? false;
    if (res.statusCode == 200 && isPdf) return res.bodyBytes;
    _decode(res); // throws ApiException with the server's message
    throw ApiException('Could not load document', status: res.statusCode);
  }

  /// One installment. The server completes the invoice and its project once
  /// the balance reaches zero. [paidAt] is YYYY-MM-DD, today when null.
  Future<Map<String, dynamic>> invoiceRecordPayment(
    int invoiceId,
    double amount, {
    String? paidAt,
    String? method,
    String? note,
  }) => _post('/api/admin/invoices', {
    'action': 'payment',
    'invoiceId': invoiceId,
    'amount': amount,
    'paidAt': ?paidAt,
    'method': ?method,
    'note': ?note,
  });

  Future<Map<String, dynamic>> invoicePaymentDelete(int paymentId) => _post(
    '/api/admin/invoices',
    {'action': 'payment-delete', 'paymentId': paymentId},
  );

  Future<Map<String, dynamic>> invoiceConfirmation(int id) =>
      _post('/api/admin/invoices', {'action': 'confirmation', 'id': id});

  Future<Map<String, dynamic>> invoiceOverdue(List<int> ids) =>
      _post('/api/admin/invoices', {'action': 'overdue', 'ids': ids});

  Future<Map<String, dynamic>> invoiceCancel(int id) =>
      _post('/api/admin/invoices', {'action': 'cancel', 'id': id});

  Future<Map<String, dynamic>> invoiceStatus(int id, String status) => _post(
    '/api/admin/invoices',
    {'action': 'status', 'id': id, 'status': status},
  );

  Future<Map<String, dynamic>> invoiceShareToken(int id) =>
      _post('/api/admin/invoices', {'action': 'share-token', 'id': id});

  // ── Projects ────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> projectsList(Map<String, dynamic> params) =>
      _post('/api/admin/projects', {'action': 'list', ...params});

  Future<Map<String, dynamic>> projectCreate(Map<String, dynamic> data) =>
      _post('/api/admin/projects', {'action': 'create', ...data});

  Future<Map<String, dynamic>> projectUpdate(Map<String, dynamic> data) =>
      _post('/api/admin/projects', {'action': 'update', ...data});

  /// E-signature contracts of one project (newest version first).
  Future<List<Map<String, dynamic>>> contractsList(int projectId) async {
    final res = await _post('/api/admin/contracts', {
      'action': 'list',
      'projectId': projectId,
    });
    return ((res['data'] as List?) ?? const [])
        .map((e) => (e as Map).cast<String, dynamic>())
        .toList();
  }

  Future<Map<String, dynamic>> contractSend(int projectId, {String? email}) =>
      _post('/api/admin/contracts', {
        'action': 'send',
        'projectId': projectId,
        if (email != null && email.isNotEmpty) 'email': email,
      });

  Future<Map<String, dynamic>> contractVoid(int id) =>
      _post('/api/admin/contracts', {'action': 'void', 'id': id});

  Future<Map<String, dynamic>> contractCountersign(int id) =>
      _post('/api/admin/contracts', {'action': 'countersign', 'id': id});

  /// Whether Meteoric's countersignature image is saved on the server.
  Future<bool> signatureSaved() async {
    final res = await _post('/api/admin/contracts', {
      'action': 'signature_status',
    });
    return res['saved'] == true;
  }

  /// The saved countersignature as PNG bytes plus the save time, or null when none is saved.
  Future<({Uint8List png, DateTime? updatedAt})?> signaturePreview() async {
    final res = await _post('/api/admin/contracts', {
      'action': 'signature_preview',
    });
    final image = res['image'];
    if (image is! String || !image.contains(',')) return null;
    return (
      png: base64Decode(image.split(',').last),
      updatedAt: DateTime.tryParse('${res['updatedAt'] ?? ''}')?.toLocal(),
    );
  }

  /// Saves the countersignature: a `data:image/png;base64,...` with a transparent background.
  Future<Map<String, dynamic>> signatureSave(String dataUrl) => _post(
    '/api/admin/contracts',
    {'action': 'save_signature', 'signature': dataUrl},
  );

  Future<Map<String, dynamic>> projectDelete(int id) =>
      _post('/api/admin/projects', {'action': 'delete', 'id': id});

  Future<Map<String, dynamic>> projectStatus(int id, String status) => _post(
    '/api/admin/projects',
    {'action': 'status', 'id': id, 'status': status},
  );

  // ── Reviews ─────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> reviewsList(Map<String, dynamic> params) =>
      _post('/api/admin/reviews', {'action': 'list', ...params});

  Future<Map<String, dynamic>> reviewStatus(int id, String status) => _post(
    '/api/admin/reviews',
    {'action': 'status', 'id': id, 'status': status},
  );

  Future<Map<String, dynamic>> reviewVerified(int id, bool isVerified) => _post(
    '/api/admin/reviews',
    {'action': 'verified', 'id': id, 'is_verified': isVerified},
  );

  Future<Map<String, dynamic>> reviewDelete(int id) =>
      _post('/api/admin/reviews', {'action': 'delete', 'id': id});

  // ── Bookings ────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> bookingsList() => _get('/api/admin/bookings');

  Future<Map<String, dynamic>> bookingStatus(String bookingId, String status) =>
      _post('/api/admin/bookings', {
        'action': 'status',
        'bookingId': bookingId,
        'status': status,
      });

  Future<Map<String, dynamic>> bookingCreateLead(Map<String, dynamic> data) =>
      _post('/api/admin/bookings', {'action': 'create-lead', ...data});

  // ── Notifications ───────────────────────────────────────────────────────
  Future<Map<String, dynamic>> notificationsList({int limit = 50}) =>
      _post('/api/admin/notifications', {'action': 'list', 'limit': limit});

  Future<Map<String, dynamic>> notificationsMarkRead(List<int> ids) =>
      _post('/api/admin/notifications', {'action': 'mark_read', 'ids': ids});

  Future<Map<String, dynamic>> notificationsMarkAllRead() =>
      _post('/api/admin/notifications', {'action': 'mark_all_read'});

  // ── Bank accounts ───────────────────────────────────────────────────────
  Future<Map<String, dynamic>> bankAccountsList() =>
      _post('/api/admin/bank-accounts', {'action': 'list'});

  Future<Map<String, dynamic>> bankAccountCreate(Map<String, dynamic> data) =>
      _post('/api/admin/bank-accounts', {'action': 'create', ...data});

  Future<Map<String, dynamic>> bankAccountUpdate(Map<String, dynamic> data) =>
      _post('/api/admin/bank-accounts', {'action': 'update', ...data});

  Future<Map<String, dynamic>> bankAccountDelete(int id) =>
      _post('/api/admin/bank-accounts', {'action': 'delete', 'id': id});

  // ── Email ───────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> emailRecipients() =>
      _post('/api/admin/email', {'action': 'recipients'});

  Future<Map<String, dynamic>> emailSend(Map<String, dynamic> data) =>
      _post('/api/admin/email', {'action': 'send', ...data});

  Future<Map<String, dynamic>> emailSent(int page, int pageSize) => _post(
    '/api/admin/email',
    {'action': 'sent', 'page': page, 'pageSize': pageSize},
  );

  Future<Map<String, dynamic>> emailDelete(int id) =>
      _post('/api/admin/email', {'action': 'delete', 'id': id});

  // ── Overview ────────────────────────────────────────────────────────────
  Future<Map<String, dynamic>> overview() => _get('/api/admin/overview');

  // ── Users / Team ───────────────────────────────────────────────────────
  Future<Map<String, dynamic>> usersListWithRoles() =>
      _post('/api/admin/users', {'action': 'list-with-roles'});

  Future<Map<String, dynamic>> usersInvite(Map<String, dynamic> data) =>
      _post('/api/admin/users', {'action': 'invite', ...data});

  Future<Map<String, dynamic>> usersUpdateRole(Map<String, dynamic> data) =>
      _post('/api/admin/users', {'action': 'update-role', ...data});

  Future<Map<String, dynamic>> usersResendInvite(Map<String, dynamic> data) =>
      _post('/api/admin/users', {'action': 'resend-invite', ...data});

  Future<Map<String, dynamic>> usersDelete(Map<String, dynamic> data) =>
      _post('/api/admin/users', {'action': 'delete', ...data});

  // ── Linear Issues ──────────────────────────────────────────────
  Future<Map<String, dynamic>> linearIssues({
    String status = 'all',
    String assignee = 'all',
    String search = '',
    int limit = 50,
    String? after,
  }) async {
    final params = <String, String>{
      'status': status,
      'assignee': assignee,
      'search': search,
      'limit': '$limit',
    };
    if (after != null) params['after'] = after;
    final qs = params.entries
        .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
        .join('&');
    return _get('/api/admin/linear-issues?$qs');
  }

  Future<Map<String, dynamic>> linearIssueUpdate(Map<String, dynamic> data) =>
      _patch('/api/admin/linear-issues', data);

  // ── Onboarding ─────────────────────────────────────────────────
  Future<Map<String, dynamic>> onboardComplete() =>
      _post('/api/admin/users', {'action': 'onboard-complete'});
}
