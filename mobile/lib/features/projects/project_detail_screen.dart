import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../more/signature_screen.dart';
import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/document_share.dart';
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

  Future<void> _loadContracts() async {
    try {
      final list = await ApiClient.instance.contractsList(
        (_project['id'] as num).toInt(),
      );
      if (mounted) setState(() => _contracts = list);
    } catch (_) {
      // Contracts are optional on this screen; the rest of the project still shows.
    }
  }

  static String _contractLabel(Map<String, dynamic> c) =>
      switch ('${c['status']}') {
        'sent' => 'Waiting for client',
        'viewed' => 'Opened by client',
        'signed' => 'Signed, to countersign',
        'completed' => 'Completed',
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

  static bool _contractActionable(Map<String, dynamic> c) =>
      const {'sent', 'viewed', 'signed'}.contains('${c['status']}');

  Future<void> _contractAction(Map<String, dynamic> c) async {
    final id = (c['id'] as num).toInt();
    if (c['status'] == 'signed') {
      if (!await _ensureSignature() || !mounted) return;
      // Countersigning sends the completed copy, so it needs a deliberate drag.
      final ok = await showSlideConfirm(
        context,
        title: 'Countersign version ${c['version']}?',
        message: 'Adds Meteoric\'s signature and emails the completed copy to both sides.',
        label: 'Slide to countersign',
      );
      if (!ok || !mounted) return;
      await _runContract(
        () => ApiClient.instance.contractCountersign(id),
        'Countersigned. Both copies emailed.',
      );
      return;
    }
    final ok = await showConfirmDialog(
      context,
      title: 'Cancel version ${c['version']}?',
      message: 'The client\'s link stops working.',
      confirmLabel: 'Cancel contract',
      destructive: true,
      icon: LucideIcons.ban,
    );
    if (!ok || !mounted) return;
    await _runContract(
      () => ApiClient.instance.contractVoid(id),
      'Contract cancelled',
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
      final drawn = await Navigator.of(
        context,
      ).push<bool>(MaterialPageRoute(builder: (_) => const SignatureScreen()));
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

  Future<void> _runContract(
    Future<Map<String, dynamic>> Function() action,
    String done,
  ) async {
    setState(() => _busy = true);
    try {
      await action();
      _snack(done);
      await _loadContracts();
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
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
      MenuAction(
        'Welcome PDF',
        LucideIcons.party_popper,
        () => _doc('welcome'),
      ),
      MenuAction(
        'Agreement PDF',
        LucideIcons.handshake,
        () => _doc('agreement'),
      ),
      MenuAction(
        'Thank you / NOC PDF',
        LucideIcons.file_check,
        () => _doc('acceptance'),
      ),
      MenuAction(
        'Edit project',
        LucideIcons.pencil,
        _edit,
        dividerBefore: true,
      ),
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
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Project'),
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
            const SizedBox(width: 4),
          ],
        ),
        bottomNavigationBar: next == null
            ? null
            : ActionBar(
                children: [
                  AccentButton(
                    height: 50,
                    onPressed: _busy ? null : () => _changeStatus(next),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Move to ${Status.get(Status.projects, next).label}',
                        ),
                        const SizedBox(width: 8),
                        Icon(
                          LucideIcons.arrow_right,
                          size: 18,
                          color: AppColors.onAccent,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          children: [
            if (client != null)
              Text(
                '${client['name'] ?? ''}',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  fontFamily: 'Satoshi',
                ),
              ),
            const SizedBox(height: 2),
            Text(
              '${_project['name'] ?? 'Project'}',
              style: AppText.display(
                TextStyle(
                  color: AppColors.text,
                  fontSize: 24,
                  fontWeight: FontWeight.w600,
                ),
                tabular: false,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 10,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                StatusBadge(meta: Status.get(Status.projects, status)),
                if (due != null)
                  Text(
                    due.$1,
                    style: TextStyle(
                      color: due.$2 ? AppColors.red : AppColors.textMuted,
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      fontFamily: 'Satoshi',
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            PipelineProgress(
              flowKey: 'projects',
              metaMap: Status.projects,
              current: status,
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                _tile('Start', _date(_project['start_date']) ?? 'Not set'),
                const SizedBox(width: 10),
                _tile('Deadline', _date(_project['deadline']) ?? 'Not set'),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                _tile(
                  'Budget',
                  budget != null && budget > 0
                      ? Fmt.money(budget, currency: currency)
                      : 'Not set',
                ),
                const SizedBox(width: 10),
                _tile('Created', _date(_project['created_at']) ?? '—'),
              ],
            ),
            if (client != null) ...[
              const SectionHead('Client'),
              ListGroup(
                children: [
                  ListRow(
                    leading: Avatar('${client['name'] ?? '?'}'),
                    title: '${client['name'] ?? '—'}',
                    subtitle: '${client['email'] ?? client['company'] ?? ''}',
                    chevron: _project['client_id'] != null,
                    onTap: _project['client_id'] == null
                        ? null
                        : () => Navigator.of(context).push(
                            AppMotion.page(
                              ClientDetailScreen(
                                client: {
                                  ...client,
                                  'id': _project['client_id'],
                                },
                              ),
                            ),
                          ),
                  ),
                ],
              ),
            ],
            // A delivered or cancelled project has nothing left to sign; keep any contract history.
            if (!closed || _contracts.isNotEmpty) ...[
              const SectionHead('E-signature'),
              ListGroup(
                children: [
                  for (final c in _contracts)
                    ListRow(
                      leading: Icon(
                        _contractIcon('${c['status']}'),
                        size: 18,
                        color: AppColors.textMuted,
                      ),
                      title: 'Version ${c['version']} · ${_contractLabel(c)}',
                      subtitle: '${c['signer_email'] ?? ''}',
                      chevron: _contractActionable(c),
                      onTap: _contractActionable(c)
                          ? () => _contractAction(c)
                          : null,
                    ),
                  if (!closed)
                    ListRow(
                      leading: Icon(
                        LucideIcons.send,
                        size: 18,
                        color: AppColors.accent,
                      ),
                      title: 'Send for signature',
                      subtitle: 'Emails the agreement to the client',
                      chevron: true,
                      onTap: _busy ? null : _sendContract,
                    ),
                ],
              ),
            ],
            if (description.isNotEmpty ||
                services.isNotEmpty ||
                notes.isNotEmpty) ...[
              const SectionHead('About'),
              KvCard(
                rows: [
                  if (services.isNotEmpty) ('Services', services),
                  if (description.isNotEmpty) ('Description', description),
                  if (notes.isNotEmpty) ('Notes', notes),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }

  /// One cell of the facts grid: small label over a bold value.
  Widget _tile(String label, String value) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: AppRadius.lgAll,
          border: Border.all(color: AppColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: TextStyle(
                color: AppColors.textFaint,
                fontSize: 12,
                fontWeight: FontWeight.w600,
                fontFamily: 'Satoshi',
              ),
            ),
            const SizedBox(height: 4),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: AppColors.text,
                fontSize: 15,
                fontWeight: FontWeight.w700,
                fontFamily: 'Satoshi',
              ),
            ),
          ],
        ),
      ),
    );
  }
}
