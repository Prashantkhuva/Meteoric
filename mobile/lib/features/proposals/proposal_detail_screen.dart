import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/detail_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/share_sheet.dart';
import '../../shared/widgets/status_flow.dart';
import '../../shared/widgets/tiptap_view.dart';
import '../email/compose_email_screen.dart';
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
    final changed = await Navigator.of(context)
        .push<bool>(AppMotion.page(ProposalFormScreen(proposal: _proposal)));
    if (changed == true && mounted) {
      _changed = true;
      await _reload();
    }
  }

  void _preview() =>
      Navigator.of(context)
          .push(AppMotion.page(ProposalPreviewScreen(proposal: _proposal)));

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
          Text(
            title,
            style: AppText.display(
              TextStyle(color: AppColors.text, fontSize: 26),
              tabular: false,
            ),
          ),
          const SizedBox(height: 14),
          body,
        ],
      ),
    ),
  );

  Widget _priceLine(
    String label,
    String value, {
    String? sub,
    bool big = false,
  }) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 14),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: TextStyle(color: AppColors.text, fontSize: 15),
              ),
              if (sub != null)
                Text(
                  sub,
                  style: TextStyle(color: AppColors.textMuted, fontSize: 13.5),
                ),
            ],
          ),
        ),
        const SizedBox(width: 12),
        Text(
          value,
          style: AppText.display(
            TextStyle(color: AppColors.text, fontSize: big ? 23 : 15),
          ),
        ),
      ],
    ),
  );

  /// Draft, Sent, Viewed, Accepted, with the dates known so far.
  Widget _progress(String? status) {
    final sent = _proposal['sent_at'] as String?;
    final viewed = _proposal['viewed_at'] as String?;
    final rejected = status == 'rejected';
    return StepPath(
      current: rejected
          ? 3
          : const ['draft', 'sent', 'viewed', 'accepted'].indexOf(status ?? ''),
      steps: [
        ('Draft', 'Created ${Fmt.date(_proposal['created_at'] as String?)}'),
        ('Sent', sent == null ? null : Fmt.date(sent)),
        (
          'Viewed',
          viewed != null
              ? Fmt.date(viewed)
              : status == 'sent'
              ? 'Not opened yet'
              : null,
        ),
        (rejected ? 'Rejected' : 'Accepted', null),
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
    final company = '${lead?['company'] ?? ''}'.trim();
    String money(num v) => Fmt.money(v, currency: _currency);
    final content = _excerpt(_proposal['content']);
    final timeline = _excerpt(_proposal['timeline']);
    final terms = _excerpt(_proposal['terms']);

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        Navigator.of(context).pop(_changed);
      },
      child: DetailPage(
        actions: [
          if (status == 'draft')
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
        ],
        bottom: ActionBar(
          children: [
            GhostButton(
              onPressed: _busy ? null : _preview,
              child: const Text('Preview'),
            ),
            if (status == 'draft')
              AccentButton(
                busy: _sending,
                onPressed: _busy ? null : _send,
                child: const Text('Send to lead'),
              )
            else
              AccentButton(
                onPressed: _busy ? null : _share,
                child: const Text('Share'),
              ),
          ],
        ),
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  leadName.isEmpty ? company : leadName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: AppColors.textMuted, fontSize: 16),
                ),
              ),
              const SizedBox(width: 12),
              StatusBadge(meta: Status.get(Status.proposals, status)),
            ],
          ),
          const SizedBox(height: 8),
          DetailTitle('${_proposal['title'] ?? 'Untitled'}'),
          PairRow(
            (label: 'Price', value: money(total), color: null),
            // A long timeline is a text of its own, further down.
            timeline.isNotEmpty && timeline.length <= 16
                ? (label: 'Time', value: timeline, color: null)
                : (
                    label: 'Created',
                    value: Fmt.date(_proposal['created_at'] as String?),
                    color: null,
                  ),
          ),
          const SectionHead('Progress'),
          _progress(status),
          const SectionHead('Pricing'),
          if (_pricingList.isEmpty)
            Text('No items yet', style: TextStyle(color: AppColors.textMuted))
          else
            ListGroup(
              children: [
                for (final item in _pricingList)
                  _priceLine(
                    '${item['description'] ?? '—'}',
                    money(
                      ((item['rate'] as num?)?.toDouble() ?? 0) *
                          ((item['quantity'] as num?)?.toDouble() ?? 1),
                    ),
                    sub: (item['quantity'] as num? ?? 1) == 1
                        ? null
                        : '${item['quantity']} × ${money(item['rate'] as num? ?? 0)}',
                  ),
                _priceLine('Total', money(total), big: true),
              ],
            ),
          const SectionHead('What it says'),
          ListGroup(
            children: [
              for (final (title, icon, text, field) in [
                ('Content', LucideIcons.list_checks, content, 'content'),
                ('Timeline', LucideIcons.calendar_range, timeline, 'timeline'),
                ('Terms', LucideIcons.scroll_text, terms, 'terms'),
              ])
                ListRow(
                  leading: IconTile(icon),
                  title: title,
                  subtitle: text.isEmpty ? 'Not written yet' : text,
                  chevron: text.isNotEmpty,
                  onTap: text.isEmpty
                      ? null
                      : () => _openSection(
                          title,
                          TipTapView(content: _proposal[field]),
                        ),
                ),
            ],
          ),
          if (lead != null) ...[
            const SectionHead('Lead'),
            ListRow(
              leading: Avatar(leadName.isEmpty ? '?' : leadName),
              title: leadName.isEmpty ? 'No name' : leadName,
              subtitle: company.isEmpty ? null : company,
            ),
            const SizedBox(height: 8),
            ContactButtons(
              phone: '${lead['phone'] ?? ''}',
              email: '${lead['email'] ?? ''}',
              onEmail: () => Navigator.of(context).push(
                AppMotion.page(
                  ComposeEmailScreen(initialTo: '${lead['email'] ?? ''}'),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
