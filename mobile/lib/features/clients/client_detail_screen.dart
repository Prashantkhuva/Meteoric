import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import 'journey_widgets.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/list_kit.dart';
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

class _ContractRow extends StatelessWidget {
  const _ContractRow({
    required this.title,
    required this.status,
    this.signedAt,
    this.onTap,
  });

  final String title;
  final String status;
  final String? signedAt;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final signed = signedAt != null && signedAt!.isNotEmpty;
    // Same word the project screen uses for a voided contract.
    final label = status == 'voided'
        ? 'Cancelled'
        : status.isEmpty
        ? ''
        : '${status[0].toUpperCase()}${status.substring(1)}';
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          children: [
            Icon(
              signed ? LucideIcons.circle_check : LucideIcons.file_text,
              size: 20,
              color: signed ? AppColors.accent : AppColors.textFaint,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 14,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
            Text(
              label,
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 12.5,
                fontFamily: 'Satoshi',
              ),
            ),
            if (onTap != null) ...[
              const SizedBox(width: 6),
              Icon(
                LucideIcons.chevron_right,
                size: 16,
                color: AppColors.textFaint,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ChecklistRow extends StatelessWidget {
  const _ChecklistRow({
    required this.title,
    required this.done,
    required this.onTap,
  });

  final String title;
  final bool done;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      checked: done,
      button: true,
      label: '$title${done ? ', done' : ''}',
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            children: [
              Icon(
                done ? LucideIcons.circle_check : LucideIcons.circle,
                size: 20,
                color: done ? AppColors.accent : AppColors.textFaint,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  title,
                  style: TextStyle(
                    color: done ? AppColors.textMuted : AppColors.text,
                    fontSize: 14,
                    fontFamily: 'Satoshi',
                    decoration: done ? TextDecoration.lineThrough : null,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ClientDetailScreenState extends State<ClientDetailScreen> {
  late Map<String, dynamic> _client;
  bool _busy = false;

  /// This client's invoices and projects; empty until loaded or on error.
  List<Map<String, dynamic>> _invoices = const [];
  List<Map<String, dynamic>> _payments = const [];
  List<Map<String, dynamic>> _projects = const [];

  /// Onboarding checklist rows (id, title, done, position).
  List<Map<String, dynamic>> _checklist = const [];

  /// Per-project journey and the client roll-up, worked out on the server.
  List<Map<String, dynamic>> _journeys = const [];
  Map<String, dynamic>? _rollup;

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
        _rollup = (res['rollup'] as Map?)?.cast<String, dynamic>();
        _leadId = res['lead_id']?.toString();
      });
      await _loadContracts();
    } catch (_) {
      // The summary is extra context; the page still works without it.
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
      padding: const EdgeInsets.only(top: 16),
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
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppColors.errorTint,
          borderRadius: AppRadius.lgAll,
        ),
        child: Row(
          children: [
            Icon(LucideIcons.clock_alert, size: 18, color: AppColors.red),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Delayed · ${late.length} ${late.length == 1 ? 'project' : 'projects'}: $names',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppColors.red,
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Billed / Paid / Outstanding. Null when invoices mix currencies.
  Widget? _moneyTiles() {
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
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Row(
        children: [
          InvoiceKpi('Billed', m(billed)),
          const SizedBox(width: 8),
          InvoiceKpi('Paid', m(paid)),
          const SizedBox(width: 8),
          InvoiceKpi(
            'Outstanding',
            m(open),
            danger: live.any((i) => i['status'] == 'overdue'),
          ),
        ],
      ),
    );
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

  @override
  Widget build(BuildContext context) {
    final name = '${_client['name'] ?? '—'}';
    final company = '${_client['company'] ?? ''}'.trim();
    final email = '${_client['email'] ?? ''}'.trim();
    final phone = '${_client['phone'] ?? ''}'.trim();
    final status = Status.get(Status.clients, _client['status']);

    return Scaffold(
      appBar: AppBar(
        actions: [
          BarIcon(
            icon: LucideIcons.pencil,
            tooltip: 'Edit client',
            onPressed: _busy ? null : _edit,
          ),
          MoreMenu(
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
          const SizedBox(width: 4),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        children: [
          Row(
            children: [
              Avatar(name, size: 56),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      style: AppText.display(
                        TextStyle(
                          color: AppColors.text,
                          fontSize: 22,
                          fontWeight: FontWeight.w600,
                        ),
                        tabular: false,
                      ),
                    ),
                    if (company.isNotEmpty && company != name) ...[
                      const SizedBox(height: 2),
                      Text(
                        company,
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 12.5,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ],
                    const SizedBox(height: 6),
                    // Tap the status to change it. An id-only open has no status
                    // until the summary loads; hold the space, no "Unknown".
                    if (_client['status'] == null)
                      const SizedBox(height: 28)
                    else
                      Semantics(
                        button: true,
                        label: 'Status ${status.label}. Change status',
                        child: InkWell(
                          onTap: _busy ? null : _openStatusSheet,
                          borderRadius: AppRadius.pillAll,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              StatusBadge(meta: status),
                              const SizedBox(width: 4),
                              Icon(
                                LucideIcons.chevron_down,
                                size: 15,
                                color: AppColors.textFaint,
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (phone.isNotEmpty || email.isNotEmpty) ...[
            const SizedBox(height: 16),
            ContactButtons(phone: phone, email: email),
          ],
          ?_moneyTiles(),
          ?_delayRow(),
          _quickActions(email),
          JourneySection(
            journeys: _journeys,
            rollup: _rollup,
            onAction: _openNextStep,
          ),
          if (_projects.isNotEmpty) ...[
            const SectionHead('Projects'),
            ListGroup(
              children: [
                for (final p in _projects.take(5))
                  ProjectRow(
                    project: p,
                    onTap: () => _open(ProjectDetailScreen(project: p)),
                    onLongPress: () {},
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
                    total: invoiceTotal(i),
                    onTap: () => _open(InvoiceDetailScreen(invoice: i)),
                    onLongPress: () {},
                  ),
              ],
            ),
          ],
          if (_contracts.isNotEmpty) ...[
            const SectionHead('Contracts'),
            ListGroup(
              children: [
                for (final c in _contracts)
                  _ContractRow(
                    title:
                        'v${c['version'] ?? '?'} · ${c['project_name'] ?? 'Project'}',
                    status: '${c['status'] ?? ''}',
                    signedAt: c['signed_at'] as String?,
                    // Contract actions (countersign, cancel) live on the project.
                    onTap: () {
                      final p = _projects.firstWhere(
                        (p) => p['id'] == c['project_id'],
                        orElse: () => const {},
                      );
                      if (p.isNotEmpty) _open(ProjectDetailScreen(project: p));
                    },
                  ),
              ],
            ),
          ],
          if (_checklist.isNotEmpty) ...[
            const SectionHead('Checklist'),
            ListGroup(
              children: [
                for (final c in _checklist)
                  _ChecklistRow(
                    title: '${c['title'] ?? ''}',
                    done: c['done'] == true,
                    onTap: () => _toggleItem(c),
                  ),
              ],
            ),
          ],
          const SectionHead('Details'),
          KvCard(
            rows: [
              ('Email', email.isEmpty ? null : email),
              ('Phone', phone.isEmpty ? null : phone),
              ('Company', company.isEmpty ? null : company),
              ('Added', Fmt.date(_client['created_at'] as String?)),
            ],
          ),
        ],
      ),
    );
  }
}
