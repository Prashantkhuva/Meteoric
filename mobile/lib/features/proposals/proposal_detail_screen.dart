import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/share_sheet.dart';
import '../../shared/widgets/status_flow.dart';
import '../../shared/widgets/tiptap_view.dart';
import '../../shared/widgets/rolling_number.dart';
import 'proposal_form_screen.dart';
import 'proposal_preview_screen.dart';

class ProposalDetailScreen extends StatefulWidget {
  const ProposalDetailScreen({super.key, required this.proposal});

  final Map<String, dynamic> proposal;

  @override
  State<ProposalDetailScreen> createState() => _ProposalDetailScreenState();
}

class _ProposalDetailScreenState extends State<ProposalDetailScreen> {
  late Map<String, dynamic> _proposal;
  bool _busy = false;
  bool _sending = false;
  bool _changed = false;

  @override
  void initState() {
    super.initState();
    _proposal = widget.proposal;
  }

  Map<String, dynamic>? get _lead {
    final lead = _proposal['lead'];
    return lead is Map ? lead.cast<String, dynamic>() : null;
  }

  List<Map<String, dynamic>> get _pricingList =>
      parseJsonList(_proposal['pricing']);

  String get _currency => (_proposal['currency'] as String?) ?? 'USD';

  Future<void> _changeStatus(String status) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await ApiClient.instance.proposalStatus(
        (_proposal['id'] as num).toInt(),
        status,
      );
      if (!mounted) return;
      setState(() {
        _proposal = {..._proposal, 'status': status};
        _changed = true;
      });
      _snack('Status updated');
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    try {
      await ApiClient.instance.proposalSend((_proposal['id'] as num).toInt());
      if (!mounted) return;
      setState(() {
        _proposal = {..._proposal, 'status': 'sent'};
        _changed = true;
      });
      _snack('Proposal sent by email');
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _share() async {
    try {
      final res = await ApiClient.instance.proposalShareToken(
        (_proposal['id'] as num).toInt(),
      );
      if (!mounted) return;
      final token = res['token'] as String?;
      if (token == null || token.isEmpty) {
        if (mounted) _snack('Could not create share link', isError: true);
        return;
      }
      final url = '${AppConfig.siteUrl}/share/proposal/$token';
      await showShareSheet(
        context,
        title: _proposal['title'] ?? 'Proposal',
        url: url,
      );
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    }
  }

  Future<void> _delete() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete proposal?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      icon: LucideIcons.trash,
    );
    if (!ok) return;

    setState(() => _busy = true);
    try {
      await ApiClient.instance.proposalDelete((_proposal['id'] as num).toInt());
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reload() async {
    try {
      final res = await ApiClient.instance.proposalGet(
        (_proposal['id'] as num).toInt(),
      );
      if (!mounted) return;
      if (res['data'] is Map) {
        setState(
          () => _proposal = (res['data'] as Map).cast<String, dynamic>(),
        );
      }
    } catch (_) {
      // Keep showing stale row if refetch fails.
    }
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  Future<void> _edit() async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => ProposalFormScreen(proposal: _proposal),
      ),
    );
    if (changed == true && mounted) {
      _changed = true;
      await _reload();
    }
  }

  void _preview() => Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => ProposalPreviewScreen(proposal: _proposal),
    ),
  );

  void _openStatusSheet() => showStatusSheet(
    context,
    title: 'Move proposal',
    metaMap: Status.proposals,
    transitions: StatusFlow.proposals,
    current: _proposal['status'] as String?,
    onSelect: _changeStatus,
    more: [
      MenuAction('Edit', LucideIcons.pencil, _edit),
      MenuAction(
        'Delete proposal',
        LucideIcons.trash,
        _delete,
        destructive: true,
      ),
    ],
  );

  /// Plain text from a TipTap doc or an HTML/plain string, for row previews.
  static String _excerpt(dynamic v) {
    if (v == null) return '';
    if (v is String) {
      return v
          .replaceAll(RegExp(r'<[^>]*>'), ' ')
          .replaceAll(RegExp(r'\s+'), ' ')
          .trim();
    }
    final out = StringBuffer();
    void walk(dynamic n) {
      if (n is Map) {
        if (n['text'] is String) out.write('${n['text']} ');
        if (n['content'] is List) (n['content'] as List).forEach(walk);
      } else if (n is List) {
        n.forEach(walk);
      }
    }

    walk(v);
    return out.toString().replaceAll(RegExp(r'\s+'), ' ').trim();
  }

  /// Opens one section (content, pricing, timeline, terms) in a sheet.
  void _openSection(String title, Widget body) => showAppSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      maxChildSize: 0.92,
      builder: (ctx, scroll) => ListView(
        controller: scroll,
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          Center(
            child: Container(
              width: 36,
              height: 4,
              margin: const EdgeInsets.only(bottom: 14),
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: AppRadius.pillAll,
              ),
            ),
          ),
          Text(
            title,
            style: TextStyle(
              color: AppColors.text,
              fontSize: 18,
              fontWeight: FontWeight.w700,
              fontFamily: 'Satoshi',
            ),
          ),
          const SizedBox(height: 14),
          body,
        ],
      ),
    ),
  );

  Widget _pricingTable(double total) {
    TextStyle st(Color c, {FontWeight w = FontWeight.w500}) =>
        TextStyle(color: c, fontSize: 14, fontWeight: w, fontFamily: 'Satoshi');
    return Column(
      children: [
        for (final item in _pricingList)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    '${item['description'] ?? '—'} × ${item['quantity'] ?? 1}',
                    style: st(AppColors.textMuted),
                  ),
                ),
                Text(
                  Fmt.money(
                    ((item['rate'] as num?)?.toDouble() ?? 0) *
                        ((item['quantity'] as num?)?.toDouble() ?? 1),
                    currency: _currency,
                  ),
                  style: st(AppColors.text, w: FontWeight.w700),
                ),
              ],
            ),
          ),
        Divider(color: AppColors.border, height: 20),
        Row(
          children: [
            Expanded(
              child: Text(
                'Total',
                style: st(AppColors.text, w: FontWeight.w700),
              ),
            ),
            Text(
              Fmt.money(total, currency: _currency),
              style: st(AppColors.text, w: FontWeight.w700),
            ),
          ],
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final lead = _lead;
    final status = _proposal['status'] is String
        ? _proposal['status'] as String
        : null;
    final total = _pricingList.fold<double>(
      0,
      (sum, item) =>
          sum +
          ((item['rate'] as num?)?.toDouble() ?? 0) *
              ((item['quantity'] as num?)?.toDouble() ?? 1),
    );
    final leadName = '${lead?['name'] ?? ''}'.trim();
    final headerSub = [
      '${lead?['company'] ?? ''}'.trim(),
      leadName,
    ].where((e) => e.isNotEmpty).join(' · ');
    final content = _excerpt(_proposal['content']);
    final timeline = _excerpt(_proposal['timeline']);
    final terms = _excerpt(_proposal['terms']);

    final Widget primary = status == 'draft'
        ? AccentButton(
            height: 50,
            onPressed: _sending || _busy ? null : _send,
            child: _sending
                ? SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppColors.onAccent,
                    ),
                  )
                : Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        LucideIcons.send,
                        size: 17,
                        color: AppColors.onAccent,
                      ),
                      const SizedBox(width: 8),
                      const Text('Send to lead'),
                    ],
                  ),
          )
        : AccentButton(
            height: 50,
            onPressed: _busy ? null : _share,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(LucideIcons.share_2, size: 17, color: AppColors.onAccent),
                const SizedBox(width: 8),
                const Text('Share'),
              ],
            ),
          );

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        Navigator.of(context).pop(_changed);
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Proposal'),
          actions: [
            BarIcon(
              icon: LucideIcons.share_2,
              tooltip: 'Share',
              onPressed: _busy ? null : _share,
            ),
            BarIcon(
              icon: LucideIcons.ellipsis_vertical,
              tooltip: 'More',
              onPressed: _busy ? null : _openStatusSheet,
            ),
            const SizedBox(width: 4),
          ],
        ),
        bottomNavigationBar: ActionBar(
          children: [
            GhostButton(
              height: 50,
              onPressed: _busy ? null : _preview,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(LucideIcons.eye, size: 17, color: AppColors.text),
                  const SizedBox(width: 8),
                  const Text('Preview'),
                ],
              ),
            ),
            primary,
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          children: [
            if (headerSub.isNotEmpty)
              Text(
                headerSub,
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 13,
                  fontFamily: 'Satoshi',
                ),
              ),
            const SizedBox(height: 2),
            Text(
              '${_proposal['title'] ?? 'Untitled'}',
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
                RollingNumber(
                  Fmt.money(total, currency: _currency),
                  style: AppText.display(
                    TextStyle(
                      color: AppColors.text,
                      fontSize: 20,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                StatusBadge(meta: Status.get(Status.proposals, status)),
                Text(
                  Fmt.date(_proposal['created_at'] as String?),
                  style: TextStyle(
                    color: AppColors.textFaint,
                    fontSize: 12,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            PipelineProgress(
              flowKey: 'proposals',
              metaMap: Status.proposals,
              current: status,
              footer: SentViewedLine(
                sentAt: _proposal['sent_at'] as String?,
                viewedAt: _proposal['viewed_at'] as String?,
                awaiting: status == 'sent',
              ),
            ),
            const SectionHead('Content'),
            ListGroup(
              children: [
                ListRow(
                  leading: const IconTile(LucideIcons.list_checks),
                  title: 'Content',
                  subtitle: content.isEmpty ? 'Not written yet' : content,
                  chevron: true,
                  onTap: () => _openSection(
                    'Content',
                    _proposal['content'] == null
                        ? const Text('Not written yet')
                        : TipTapView(content: _proposal['content']),
                  ),
                ),
                ListRow(
                  leading: const IconTile(LucideIcons.indian_rupee),
                  title: 'Pricing',
                  subtitle: _pricingList.isEmpty
                      ? 'No items'
                      : '${_pricingList.length} ${_pricingList.length == 1 ? 'item' : 'items'} · ${Fmt.money(total, currency: _currency)}',
                  chevron: true,
                  onTap: () => _openSection('Pricing', _pricingTable(total)),
                ),
                ListRow(
                  leading: const IconTile(LucideIcons.calendar_range),
                  title: 'Timeline',
                  subtitle: timeline.isEmpty ? '—' : timeline,
                  chevron: true,
                  onTap: () => _openSection(
                    'Timeline',
                    TipTapView(content: _proposal['timeline'] ?? '—'),
                  ),
                ),
                ListRow(
                  leading: const IconTile(LucideIcons.scroll_text),
                  title: 'Terms',
                  subtitle: terms.isEmpty ? '—' : terms,
                  chevron: true,
                  onTap: () => _openSection(
                    'Terms',
                    TipTapView(content: _proposal['terms'] ?? '—'),
                  ),
                ),
              ],
            ),
            if (lead != null) ...[
              const SectionHead('Lead'),
              ListGroup(
                children: [
                  ListRow(
                    leading: Avatar(leadName.isEmpty ? '?' : leadName),
                    title: leadName.isEmpty ? '—' : leadName,
                    subtitle: [
                      '${lead['email'] ?? ''}'.trim(),
                      '${lead['phone'] ?? ''}'.trim(),
                    ].where((e) => e.isNotEmpty).join(' · '),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
