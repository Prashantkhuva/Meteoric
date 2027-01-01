import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import 'journey_widgets.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/native.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/list_page.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/status_flow.dart';
import '../email/compose_email_screen.dart';
import '../invoices/invoice_detail_screen.dart';
import '../invoices/invoice_form_screen.dart';
import '../invoices/invoices_screen.dart';
import '../projects/project_detail_screen.dart';
import '../projects/project_form_screen.dart';
import '../proposals/proposal_form_screen.dart';
import '../projects/projects_screen.dart';
import 'client_form_screen.dart';

class ClientDetailScreen extends StatefulWidget {
  const ClientDetailScreen({super.key, required this.client});

  final Map<String, dynamic> client;

  @override
  State<ClientDetailScreen> createState() => _ClientDetailScreenState();
}

class _ClientDetailScreenState extends State<ClientDetailScreen> {
  late Map<String, dynamic> _client;
  bool _busy = false;
  bool _loaded = false;

  /// This client's invoices and projects; empty until loaded or on error.
  List<Map<String, dynamic>> _invoices = const [];
  List<Map<String, dynamic>> _payments = const [];
  List<Map<String, dynamic>> _projects = const [];

  /// Onboarding checklist rows (id, title, done, position).
  List<Map<String, dynamic>> _checklist = const [];

  /// Per-project journey, worked out on the server.
  List<Map<String, dynamic>> _journeys = const [];

  /// The lead with this client's email: proposals start from a lead.
  String? _leadId;

  /// E-signature contracts of this client's projects, newest first.
  List<Map<String, dynamic>> _contracts = const [];

  @override
  void initState() {
    super.initState();
    _client = widget.client;
    _loadSummary();
  }

  Future<void> _loadSummary() async {
    try {
      final res = await ApiClient.instance.clientSummary(
        (_client['id'] as num).toInt(),
      );
      List<Map<String, dynamic>> rows(Object? v) => [
        for (final e in (v as List?) ?? const [])
          (e as Map).cast<String, dynamic>(),
      ];
      if (!mounted) return;
      setState(() {
        // Duplicate-email navigation opens this screen with only an id.
        final row = res['client'];
        if (row is Map) {
          _client = {..._client, ...row.cast<String, dynamic>()};
        }
        _invoices = rows(res['invoices']);
        _projects = rows(res['projects']);
        _payments = rows(res['payments']);
        _checklist = rows(res['checklist']);
        _journeys = rows(res['journeys']);
        _leadId = res['lead_id']?.toString();
      });
      setState(() => _loaded = true);
      await _loadContracts();
    } catch (_) {
      // The summary is extra context; the page still works without it.
    } finally {
      if (mounted) setState(() => _loaded = true);
    }
  }

  /// One request per project, using the existing contracts endpoint.
  /// A failed project is skipped so the rest still show.
  Future<void> _loadContracts() async {
    final names = {
      for (final p in _projects) (p['id'] as num).toInt(): '${p['name'] ?? ''}',
    };
    final lists = await Future.wait(
      _projects
          .take(10)
          .map(
            (p) => ApiClient.instance
                .contractsList((p['id'] as num).toInt())
                .catchError((_) => <Map<String, dynamic>>[]),
          ),
    );
    final all =
        [
          for (final list in lists)
            for (final c in list)
              {...c, 'project_name': names[(c['project_id'] as num?)?.toInt()]},
        ]..sort((a, b) {
          final byProject = '${a['project_name']}'.compareTo(
            '${b['project_name']}',
          );
          if (byProject != 0) return byProject;
          return ((b['version'] as num?) ?? 0).compareTo(
            (a['version'] as num?) ?? 0,
          );
        });
    if (!mounted) return;
    setState(() => _contracts = all);
  }

  /// Optimistic toggle; reloads the summary if the server rejects it.
  Future<void> _toggleItem(Map<String, dynamic> item) async {
    final next = item['done'] != true;
    setState(() {
      _checklist = [
        for (final c in _checklist)
          c['id'] == item['id'] ? {...c, 'done': next} : c,
      ];
    });
    try {
      await ApiClient.instance.clientChecklistToggle(
        (item['id'] as num).toInt(),
        next,
      );
    } catch (err) {
      if (mounted) {
        _snack(err.toString(), isError: true);
        _loadSummary();
      }
    }
  }

  /// Create things for this client without leaving the page; each form starts with the client filled in.
  Widget _quickActions(String email) {
    final id = '${_client['id']}';
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          AppChip(
            label: 'Project',
            icon: LucideIcons.plus,
            onTap: () => _open(ProjectFormScreen(initialClientId: id)),
          ),
          AppChip(
            label: 'Proposal',
            icon: LucideIcons.plus,
            onTap: () => _open(ProposalFormScreen(initialLeadId: _leadId)),
          ),
          AppChip(
            label: 'Invoice',
            icon: LucideIcons.plus,
            onTap: () => _open(InvoiceFormScreen(initialClientId: id)),
          ),
          if (email.isNotEmpty)
            AppChip(
              label: 'Email',
              icon: LucideIcons.mail,
              onTap: () => _open(ComposeEmailScreen(initialTo: email)),
            ),
        ],
      ),
    );
  }

  /// The next step of a journey opens where it is done: the project, a new invoice, or an existing one.
  void _openNextStep(Map<String, dynamic> journey) {
    final projectId = (journey['project_id'] as num).toInt();
    final next = (journey['next'] as Map?)?.cast<String, dynamic>();
    final action = next?['action'];
    if (action == 'new_invoice') {
      _open(
        InvoiceFormScreen(
          initialClientId: '${_client['id']}',
          initialProjectId: '$projectId',
        ),
      );
      return;
    }
    if (action == 'invoice') {
      final inv = _invoices.firstWhere(
        (i) => i['id'] == next?['invoice_id'],
        orElse: () => const {},
      );
      if (inv.isNotEmpty) {
        _open(InvoiceDetailScreen(invoice: inv));
        return;
      }
    }
    final p = _projects.firstWhere(
      (p) => p['id'] == projectId,
      orElse: () => const {},
    );
    if (p.isNotEmpty) _open(ProjectDetailScreen(project: p));
  }

  Future<void> _open(Widget page) async {
    await Navigator.of(context).push(AppMotion.page(page));
    if (mounted) _loadSummary();
  }

  /// Projects past their deadline and not yet completed or cancelled.
  /// Computed from dates, so it can't go stale like a stored flag.
  Widget? _delayRow() {
    final today = DateTime.now();
    final day = DateTime(today.year, today.month, today.day);
    final late = _projects.where((p) {
      if (p['status'] == 'completed' || p['status'] == 'cancelled') {
        return false;
      }
      final due = DateTime.tryParse('${p['deadline']}');
      return due != null &&
          DateTime(due.year, due.month, due.day).isBefore(day);
    }).toList();
    if (late.isEmpty) return null;
    final names = late.map((p) => '${p['name'] ?? 'Project'}').join(', ');
    return ListRow(
      leading: CircleAvatar(
        radius: 21,
        backgroundColor: AppColors.card,
        child: Icon(LucideIcons.clock_alert, size: 19, color: AppColors.red),
      ),
      title: late.length == 1
          ? 'A project is past its deadline'
          : '${late.length} projects are past their deadline',
      titleColor: AppColors.red,
      subtitle: names,
      subtitleMaxLines: 2,
    );
  }

  /// Billed and still open. Null when invoices mix currencies.
  (String, String)? _money() {
    final live = _invoices
        .where((i) => i['status'] != 'draft' && i['status'] != 'cancelled')
        .toList();
    if (live.isEmpty) return null;
    final currencies = {for (final i in live) '${i['currency'] ?? 'USD'}'};
    if (currencies.length != 1) return null;
    final currency = currencies.first;
    double sum(bool Function(Map<String, dynamic>) test) =>
        live.where(test).fold(0, (a, i) => a + invoiceTotal(i));
    // Paid = installments received; an invoice marked paid counts in full even
    // when it was settled without installment records.
    final received = <Object?, double>{};
    for (final p in _payments) {
      received[p['invoice_id']] =
          (received[p['invoice_id']] ?? 0) +
          ((p['amount'] as num?)?.toDouble() ?? 0);
    }
    final paid = live.fold<double>(
      0,
      (a, i) =>
          a +
          (i['status'] == 'paid'
              ? invoiceTotal(i)
              : (received[i['id']] ?? 0).clamp(0, invoiceTotal(i)).toDouble()),
    );
    final billed = sum((_) => true);
    final open = (billed - paid).clamp(0, double.infinity).toDouble();
    String m(double v) => Fmt.compactMoney(v, currency: currency);
    return (m(billed), open > 0 ? '${m(open)} open' : 'All paid');
  }

  Future<void> _changeStatus(String status) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await ApiClient.instance.clientStatus(
        (_client['id'] as num).toInt(),
        status,
      );
      if (!mounted) return;
      setState(() => _client = {..._client, 'status': status});
      _snack('Status updated');
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete ${_client['name'] ?? 'this client'}?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      icon: LucideIcons.trash,
    );
    if (!ok || !mounted) return;

    setState(() => _busy = true);
    try {
      await ApiClient.instance.clientDelete((_client['id'] as num).toInt());
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _edit() async {
    final changed = await Navigator.of(context)
        .push<bool>(AppMotion.page(ClientFormScreen(client: _client)));
    if (changed == true && mounted) await _loadSummary();
  }

  /// Client status is not a pipeline: any status can follow any other.
  void _openStatusSheet() {
    final keys = Status.clients.keys.toList();
    showStatusSheet(
      context,
      title: 'Client status',
      metaMap: Status.clients,
      transitions: {
        for (final k in keys) k: [...keys.where((x) => x != k)],
      },
      current: _client['status'] as String?,
      onSelect: _changeStatus,
      pipeline: false,
    );
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  /// Stays put while the page scrolls, so the status bar keeps the client's
  /// colour behind it and Back is always in reach.
  Widget _bar(ClientColor colour) => Container(
    color: colour.fill,
    padding: EdgeInsets.fromLTRB(
      20,
      MediaQuery.paddingOf(context).top + 4,
      20,
      0,
    ),
    child: Row(
      children: [
        PageBack(color: colour.ink),
        const Spacer(),
        IconButton(
          onPressed: _busy ? null : _edit,
          tooltip: 'Edit client',
          icon: Icon(LucideIcons.pencil, size: 20, color: colour.ink),
        ),
        MoreMenu(
          color: colour.ink,
          actions: [
            MenuAction(
              'Change status',
              LucideIcons.arrow_left_right,
              _openStatusSheet,
            ),
            MenuAction(
              'Delete client',
              LucideIcons.trash,
              _delete,
              destructive: true,
              dividerBefore: true,
            ),
          ],
        ),
      ],
    ),
  );

  /// Top of the page in the client's colour, with a curved bottom edge.
  Widget _cover(ClientColor colour, String name, String email, String phone) {
    final company = '${_client['company'] ?? ''}'.trim();
    final status = Status.get(Status.clients, _client['status']);
    final tel = phone.replaceAll(RegExp(r'[^\d+]'), '');
    final money = _money();
    Widget contact(IconData icon, String tooltip, VoidCallback onPressed) =>
        Padding(
          padding: const EdgeInsets.only(right: 8),
          child: CircleButton(
            icon: icon,
            tooltip: tooltip,
            fill: colour.ink,
            color: colour.fill,
            onPressed: onPressed,
          ),
        );

    return ClipPath(
      clipper: const _CurvedBottom(),
      child: Container(
        color: colour.fill,
        padding: EdgeInsets.fromLTRB(20, 10, 20, _CurvedBottom.depth + 22),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // An id-only open has no status until the summary loads; hold the
            // space, no "Unknown".
            if (_client['status'] == null)
              const SizedBox(height: 28)
            else
              Semantics(
                button: true,
                label: 'Status ${status.label}. Change status',
                excludeSemantics: true,
                child: Pressable(
                  onPressed: _busy ? null : _openStatusSheet,
                  child: SizedBox(
                    height: 28,
                    child: Row(
                      children: [
                        Flexible(
                          child: Text(
                            company.isNotEmpty && company != name
                                ? '$company, ${status.label.toLowerCase()}'
                                : status.label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: colour.ink, fontSize: 16),
                          ),
                        ),
                        const SizedBox(width: 4),
                        Icon(
                          LucideIcons.chevron_down,
                          size: 16,
                          color: colour.ink,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            const SizedBox(height: 4),
            Text(
              name,
              style: AppText.display(
                TextStyle(color: colour.ink, fontSize: 40, height: 1.04),
                tabular: false,
              ),
            ),
            const SizedBox(height: 24),
            Row(
              children: [
                if (tel.isNotEmpty) ...[
                  contact(
                    LucideIcons.phone,
                    'Call',
                    () => Native.openUrl('tel:$tel'),
                  ),
                  contact(
                    LucideIcons.message_circle,
                    'WhatsApp',
                    () => Native.openUrl(
                      'https://wa.me/${tel.replaceAll('+', '')}',
                    ),
                  ),
                ],
                if (email.isNotEmpty)
                  contact(
                    LucideIcons.mail,
                    'Email',
                    () => _open(ComposeEmailScreen(initialTo: email)),
                  ),
                if (money != null)
                  Expanded(
                    child: MergeSemantics(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(
                            'Billed, ${money.$2[0].toLowerCase()}${money.$2.substring(1)}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: colour.ink, fontSize: 13.5),
                          ),
                          Text(
                            money.$1,
                            style: AppText.tabular(
                              TextStyle(
                                color: colour.ink,
                                fontSize: 18,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  /// What happens next with this client, and the button that does it.
  Widget? _nextStep() {
    final journey = leadingJourney(_journeys);
    if (journey == null) return null;
    final next = journey['next'] as Map;
    return Padding(
      padding: const EdgeInsets.only(top: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            next['turn'] == 'you' ? 'Your move' : 'Waiting on client',
            style: TextStyle(color: AppColors.textMuted, fontSize: 13.5),
          ),
          const SizedBox(height: 5),
          Text(
            '${next['label']}',
            style: AppText.display(
              TextStyle(color: AppColors.text, fontSize: 25, height: 1.12),
              tabular: false,
            ).copyWith(fontWeight: FontWeight.w300),
          ),
          const SizedBox(height: 16),
          AccentButton(
            height: 44,
            onPressed: () => _openNextStep(journey),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Text(journeyActionLabel(journey)),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final name = '${_client['name'] ?? 'Client'}';
    final company = '${_client['company'] ?? ''}'.trim();
    final email = '${_client['email'] ?? ''}'.trim();
    final phone = '${_client['phone'] ?? ''}'.trim();
    final colour = ClientColor.of(_client['id'] ?? name);

    RowState open(Widget Function() page) => RowState(
      selected: false,
      selecting: false,
      onTap: () => _open(page()),
      onLongPress: () {},
    );

    return AnnotatedRegion<SystemUiOverlayStyle>(
      // The status bar sits on the client's colour.
      value: colour.ink.computeLuminance() > 0.5
          ? SystemUiOverlayStyle.light
          : SystemUiOverlayStyle.dark,
      child: Scaffold(
        body: Column(
          children: [
            _bar(colour),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _loadSummary,
                color: AppColors.accent,
                backgroundColor: AppColors.overlay,
                child: ListView(
                  padding: EdgeInsets.only(
                    bottom: 32 + MediaQuery.paddingOf(context).bottom,
                  ),
                  children: [
                    _cover(colour, name, email, phone),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: !_loaded
                          ? const Padding(
                              padding: EdgeInsets.only(top: 20),
                              child: SkeletonRows(count: 5),
                            )
                          : Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                ?_nextStep(),
                                const SizedBox(height: 12),
                                _quickActions(email),
                                ?_delayRow(),
                                JourneySection(
                                  journeys: _journeys,
                                  onAction: _openNextStep,
                                ),
                                if (_projects.isNotEmpty) ...[
                                  const SectionHead('Projects'),
                                  ListGroup(
                                    children: [
                                      for (final p in _projects.take(5))
                                        ProjectRow(
                                          project: p,
                                          state: open(
                                            () =>
                                                ProjectDetailScreen(project: p),
                                          ),
                                        ),
                                    ],
                                  ),
                                ],
                                if (_invoices.isNotEmpty) ...[
                                  const SectionHead('Invoices'),
                                  ListGroup(
                                    children: [
                                      for (final i in _invoices.take(5))
                                        InvoiceRow(
                                          invoice: i,
                                          state: open(
                                            () =>
                                                InvoiceDetailScreen(invoice: i),
                                          ),
                                        ),
                                    ],
                                  ),
                                ],
                                if (_contracts.isNotEmpty) ...[
                                  const SectionHead('Agreements'),
                                  ListGroup(
                                    children: [
                                      for (final c in _contracts)
                                        _contractRow(c),
                                    ],
                                  ),
                                ],
                                if (_checklist.isNotEmpty) ...[
                                  SectionHead(
                                    'Checklist',
                                    action:
                                        '${_checklist.where((c) => c['done'] == true).length} of ${_checklist.length} done',
                                  ),
                                  ListGroup(
                                    children: [
                                      for (final c in _checklist) _checkRow(c),
                                    ],
                                  ),
                                ],
                                const SectionHead('Contact'),
                                KvCard(
                                  rows: [
                                    ('Email', email.isEmpty ? null : email),
                                    ('Phone', phone.isEmpty ? null : phone),
                                    (
                                      'Company',
                                      company.isEmpty ? null : company,
                                    ),
                                    (
                                      'Added',
                                      Fmt.date(
                                        _client['created_at'] as String?,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _contractRow(Map<String, dynamic> c) {
    final signed = '${c['signed_at'] ?? ''}'.isNotEmpty;
    final status = '${c['status'] ?? ''}';
    return ListRow(
      leading: CircleAvatar(
        radius: 21,
        backgroundColor: AppColors.card,
        child: Icon(
          signed ? LucideIcons.check : LucideIcons.file_text,
          size: 19,
          color: signed ? AppColors.emerald : AppColors.text,
        ),
      ),
      title: '${c['project_name'] ?? 'Project'}',
      subtitle: [
        'Version ${c['version'] ?? '?'}',
        // Same word the project screen uses for a voided contract.
        if (status.isNotEmpty) status == 'voided' ? 'cancelled' : status,
      ].join(', '),
      chevron: true,
      // Countersign and cancel live on the project.
      onTap: () {
        final p = _projects.firstWhere(
          (p) => p['id'] == c['project_id'],
          orElse: () => const {},
        );
        if (p.isNotEmpty) _open(ProjectDetailScreen(project: p));
      },
    );
  }

  Widget _checkRow(Map<String, dynamic> c) {
    final done = c['done'] == true;
    final title = '${c['title'] ?? ''}';
    return Semantics(
      checked: done,
      child: ListRow(
        semanticLabel: title,
        leading: CheckMark(checked: done),
        title: title,
        titleColor: done ? AppColors.textMuted : null,
        titleMaxLines: 3,
        onTap: () {
          Haptic.tap();
          _toggleItem(c);
        },
      ),
    );
  }
}

/// Bottom edge that bows down in the middle, like a page being turned.
class _CurvedBottom extends CustomClipper<Path> {
  const _CurvedBottom();

  static const depth = 28.0;

  @override
  Path getClip(Size size) => Path()
    ..lineTo(0, size.height - depth)
    ..quadraticBezierTo(
      size.width / 2,
      size.height + depth,
      size.width,
      size.height - depth,
    )
    ..lineTo(size.width, 0)
    ..close();

  @override
  bool shouldReclip(_CurvedBottom old) => false;
}
