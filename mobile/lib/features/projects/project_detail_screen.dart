import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../more/signature_screen.dart';
import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/detail_kit.dart';
import '../../shared/widgets/document_share.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/slide_to_confirm.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/status_flow.dart';
import '../clients/client_detail_screen.dart';
import 'project_form_screen.dart';
import 'projects_screen.dart' show projectDueLabel;

class ProjectDetailScreen extends StatefulWidget {
  const ProjectDetailScreen({super.key, required this.project});

  final Map<String, dynamic> project;

  @override
  State<ProjectDetailScreen> createState() => _ProjectDetailScreenState();
}

class _ProjectDetailScreenState extends State<ProjectDetailScreen> {
  late Map<String, dynamic> _project;
  bool _busy = false;
  bool _changed = false;

  @override
  void initState() {
    super.initState();
    _project = widget.project;
    _loadContracts();
  }

  Map<String, dynamic>? get _client {
    final client = _project['client'];
    return client is Map ? client.cast<String, dynamic>() : null;
  }

  List<Map<String, dynamic>> _contracts = const [];
  bool _contractsLoading = true;

  /// Changes to rebuild the slider at its start after a failed attempt.
  int _slide = 0;

  Future<void> _loadContracts() async {
    try {
      final list = await ApiClient.instance.contractsList(
        (_project['id'] as num).toInt(),
      );
      if (mounted) setState(() => _contracts = list);
    } catch (_) {
      // Contracts are optional on this screen; the rest of the project still shows.
    } finally {
      if (mounted) setState(() => _contractsLoading = false);
    }
  }

  static String _contractLabel(Map<String, dynamic> c) =>
      switch ('${c['status']}') {
        'sent' => 'Waiting for client',
        'viewed' => 'Opened by client',
        'signed' => 'Signed, to countersign',
        'completed' => 'Signed by both sides',
        'declined' => 'Declined',
        _ => 'Cancelled',
      };

  static IconData _contractIcon(String status) => switch (status) {
    'completed' => LucideIcons.badge_check,
    'signed' => LucideIcons.pen_line,
    'viewed' => LucideIcons.eye,
    'voided' || 'declined' => LucideIcons.ban,
    _ => LucideIcons.clock,
  };

  /// Countersigning emails the completed copy, so it takes a deliberate drag.
  Future<void> _countersign(Map<String, dynamic> c) async {
    var ok = false;
    if (await _ensureSignature() && mounted) {
      ok = await _runContract(
        () => ApiClient.instance.contractCountersign((c['id'] as num).toInt()),
        'Countersigned. Both copies emailed.',
      );
    }
    // Nothing was signed: put the slider back to its start.
    if (!ok && mounted) setState(() => _slide++);
  }

  Future<void> _cancelContract(Map<String, dynamic> c) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Cancel version ${c['version']}?',
      message: 'The client\'s link stops working.',
      confirmLabel: 'Cancel it',
      cancelLabel: 'Keep it',
      destructive: true,
      icon: LucideIcons.ban,
    );
    if (!ok || !mounted) return;
    await _runContract(
      () => ApiClient.instance.contractVoid((c['id'] as num).toInt()),
      'Agreement cancelled',
    );
  }

  /// No saved Meteoric signature yet: set it first, then come back. The server refuses
  /// to send or countersign without one, so a failed check here still stops there.
  Future<bool> _ensureSignature() async {
    final saved = await ApiClient.instance.signatureSaved().catchError(
      (_) => true,
    );
    if (!saved) {
      if (!mounted) return false;
      final drawn = await Navigator.of(context)
          .push<bool>(AppMotion.page(const SignatureScreen()));
      if (drawn != true) return false;
    }
    return mounted;
  }

  Future<void> _sendContract() async {
    if (!await _ensureSignature() || !mounted) return;
    final ok = await showConfirmDialog(
      context,
      title: 'Send for signature?',
      message: 'The agreement is emailed to the client on this project. A link valid for 14 days.',
      confirmLabel: 'Send',
      icon: LucideIcons.send,
    );
    if (!ok || !mounted) return;
    await _runContract(
      () => ApiClient.instance.contractSend((_project['id'] as num).toInt()),
      'Sent for signature',
    );
  }

  Future<bool> _runContract(
    Future<Map<String, dynamic>> Function() action,
    String done,
  ) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return true;
      _snack(done);
      await _loadContracts();
      return true;
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changeStatus(String status) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await ApiClient.instance.projectStatus(
        (_project['id'] as num).toInt(),
        status,
      );
      if (!mounted) return;
      setState(() {
        _project = {..._project, 'status': status};
        _changed = true;
      });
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
      title: 'Delete this project?',
      message:
          '${_project['name'] ?? 'This project'} will be removed. '
          'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      icon: LucideIcons.trash,
    );
    if (!ok || !mounted) return;

    setState(() => _busy = true);
    try {
      await ApiClient.instance.projectDelete((_project['id'] as num).toInt());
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
        .push<Object?>(AppMotion.page(ProjectFormScreen(project: _project)));
    if (changed is Map<String, dynamic> && mounted) {
      setState(() {
        _project = {..._project, ...changed};
        _changed = true;
      });
    }
  }

  void _openStatusSheet() => showStatusSheet(
    context,
    title: 'Move project',
    metaMap: Status.projects,
    transitions: StatusFlow.projects,
    current: _project['status'] as String?,
    onSelect: _changeStatus,
    more: [
      MenuAction('Edit project', LucideIcons.pencil, _edit),
      MenuAction(
        'Delete project',
        LucideIcons.trash,
        _delete,
        destructive: true,
      ),
    ],
  );

  void _doc(String type) => shareDocument(
    context,
    type: type,
    id: (_project['id'] as num).toInt(),
    fileName: 'meteoric-$type-${_project['name'] ?? _project['id']}',
  );

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  String? _date(Object? v) {
    final s = '${v ?? ''}';
    return s.isEmpty ? null : Fmt.date(s);
  }

  @override
  Widget build(BuildContext context) {
    final client = _client;
    final budget = (_project['budget'] as num?)?.toDouble();
    final currency = (_project['currency'] as String?) ?? 'INR';
    final status = _project['status'] is String
        ? _project['status'] as String
        : null;
    final closed = status == 'completed' || status == 'cancelled';
    final next = StatusFlow.nextStep(StatusFlow.projects, status);
    final due = projectDueLabel(_project);
    final description = '${_project['description'] ?? ''}'.trim();
    final services = '${_project['services'] ?? ''}'.trim();
    final notes = '${_project['notes'] ?? ''}'.trim();

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        Navigator.of(context).pop(_changed);
      },
      child: DetailPage(
        actions: [
          BarIcon(
            icon: LucideIcons.pencil,
            tooltip: 'Edit project',
            onPressed: _busy ? null : _edit,
          ),
          BarIcon(
            icon: LucideIcons.ellipsis_vertical,
            tooltip: 'More',
            onPressed: _busy ? null : _openStatusSheet,
          ),
        ],
        children: [
          if (client != null) ...[
            Semantics(
              button: _project['client_id'] != null,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: _project['client_id'] == null
                    ? null
                    : () => Navigator.of(context).push(
                        AppMotion.page(
                          ClientDetailScreen(
                            client: {...client, 'id': _project['client_id']},
                          ),
                        ),
                      ),
                child: Row(
                  children: [
                    ClientSwatch(
                      id: _project['client_id'],
                      name: '${client['name'] ?? '?'}',
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        '${client['name'] ?? 'Client'}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppColors.text,
                          fontSize: 16,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
          ],
          DetailTitle('${_project['name'] ?? 'Project'}'),
          const SizedBox(height: 28),
          PipelineProgress(
            flowKey: 'projects',
            metaMap: Status.projects,
            current: status,
            next: next,
            onNext: _busy || next == null ? null : () => _changeStatus(next),
          ),
          PairRow(
            (
              label: 'Budget',
              value: budget != null && budget > 0
                  ? Fmt.money(budget, currency: currency)
                  : 'Not set',
              color: null,
            ),
            (
              label: due == null ? 'Deadline' : due.$1,
              value: _date(_project['deadline']) ?? 'Not set',
              color: due != null && due.$2 ? AppColors.red : null,
            ),
          ),
          // A delivered or cancelled project has nothing left to sign; keep any contract history.
          if (!closed || _contracts.isNotEmpty) ...[
            const SectionHead('Agreement'),
            if (_contractsLoading)
              const SkeletonRows(count: 1)
            else ...[
              for (final c in _contracts)
                if (c['status'] == 'signed') _toCountersign(c),
              ListGroup(
                children: [
                  for (final c in _contracts)
                    if (c['status'] != 'signed') _contractRow(c),
                  if (!closed)
                    ListRow(
                      leading: const IconTile(LucideIcons.send),
                      title: _contracts.isEmpty
                          ? 'Send for signature'
                          : 'Send a new version',
                      subtitle: 'Emails the agreement to the client',
                      chevron: true,
                      onTap: _busy ? null : _sendContract,
                    ),
                ],
              ),
            ],
          ],
          const SectionHead('Documents'),
          ListGroup(
            children: [
              for (final (type, icon, title, note) in const [
                (
                  'welcome',
                  LucideIcons.party_popper,
                  'Welcome PDF',
                  'For the start of the project',
                ),
                (
                  'agreement',
                  LucideIcons.handshake,
                  'Agreement PDF',
                  'Scope, price and terms',
                ),
                (
                  'acceptance',
                  LucideIcons.file_check,
                  'Thank-you letter',
                  'For the end of the project',
                ),
              ])
                ListRow(
                  leading: IconTile(icon),
                  title: title,
                  subtitle: note,
                  trailing: Icon(
                    LucideIcons.share_2,
                    size: 18,
                    color: AppColors.textMuted,
                  ),
                  onTap: () => _doc(type),
                ),
            ],
          ),
          const SectionHead('Details'),
          KvCard(
            rows: [
              ('Started', _date(_project['start_date'])),
              ('Added', _date(_project['created_at'])),
              ('Services', services),
              ('Description', description),
              ('Notes', notes),
            ],
          ),
        ],
      ),
    );
  }

  /// The client has signed: our signature is the next move.
  Widget _toCountersign(Map<String, dynamic> c) => Container(
    margin: const EdgeInsets.only(top: 8, bottom: 8),
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: AppColors.card,
      borderRadius: BorderRadius.circular(26),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                'Signed by ${c['signer_name'] ?? c['signer_email'] ?? 'the client'}',
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 16,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
            const SizedBox(width: 12),
            StatusPill(label: 'Your turn', color: AppColors.amber),
          ],
        ),
        const SizedBox(height: 6),
        Text(
          'Your signature is next. Both copies are then emailed.',
          style: TextStyle(color: AppColors.textMuted, fontSize: 13.5),
        ),
        const SizedBox(height: 16),
        SlideToConfirm(
          key: ValueKey('sign-${c['id']}-$_slide'),
          label: 'Slide to countersign',
          onConfirmed: () => _countersign(c),
        ),
      ],
    ),
  );

  Widget _contractRow(Map<String, dynamic> c) {
    final status = '${c['status']}';
    final open = status == 'sent' || status == 'viewed';
    return ListRow(
      leading: IconTile(
        _contractIcon(status),
        color: status == 'completed' ? AppColors.emerald : null,
      ),
      title: _contractLabel(c),
      subtitle: [
        'Version ${c['version']}',
        if ('${c['signer_email'] ?? ''}'.isNotEmpty) '${c['signer_email']}',
      ].join(', '),
      trailing: open
          ? IconButton(
              tooltip: 'Cancel agreement',
              onPressed: _busy ? null : () => _cancelContract(c),
              icon: Icon(LucideIcons.x, size: 18, color: AppColors.textMuted),
            )
          : null,
    );
  }
}
