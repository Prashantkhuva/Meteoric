import 'package:flutter/material.dart';

import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import 'common.dart';
import 'filter_bar.dart' show SheetGrabber;
import 'list_kit.dart';

/// Guided status transitions per entity, mirroring the web admin flow.
/// Values list the statuses a record may legally move to from its key.
class StatusFlow {
  static const Map<String, List<String>> invoices = {
    'draft': ['sent', 'cancelled'],
    'sent': ['partial', 'paid', 'overdue', 'cancelled'],
    'partial': ['paid', 'overdue', 'cancelled'],
    'overdue': ['partial', 'paid', 'cancelled'],
    'paid': [],
    'cancelled': [],
  };

  static const Map<String, List<String>> proposals = {
    'draft': ['sent'],
    'sent': ['viewed', 'accepted', 'rejected'],
    'viewed': ['accepted', 'rejected'],
    'accepted': [],
    'rejected': [],
  };

  static const Map<String, List<String>> leads = {
    'inquiry': ['discovery', 'lost'],
    'discovery': ['proposal', 'lost'],
    'proposal': ['in_progress', 'lost'],
    'in_progress': ['completed', 'lost'],
    'completed': [],
    'lost': [],
  };

  static const Map<String, List<String>> projects = {
    'planning': ['in_progress', 'cancelled'],
    'in_progress': ['review', 'on_hold', 'cancelled'],
    'review': ['completed', 'on_hold', 'cancelled'],
    'on_hold': ['in_progress', 'cancelled'],
    'completed': [],
    'cancelled': [],
  };

  /// One step back per lead status, to undo a wrong move or reopen a lost lead.
  static const Map<String, String> leadsBack = {
    'discovery': 'inquiry',
    'proposal': 'discovery',
    'in_progress': 'proposal',
    'completed': 'in_progress',
    'lost': 'inquiry',
  };

  static const Set<String> destructive = {'lost', 'cancelled', 'rejected'};

  /// Happy-path order per flow, for the pipeline progress bar.
  static const Map<String, List<String>> order = {
    'leads': ['inquiry', 'discovery', 'proposal', 'in_progress', 'completed'],
    'proposals': ['draft', 'sent', 'viewed', 'accepted'],
    'invoices': ['draft', 'sent', 'partial', 'paid'],
    'projects': ['planning', 'in_progress', 'review', 'completed'],
  };

  /// First legal next step that is not destructive — the primary action.
  static String? nextStep(Map<String, List<String>> transitions, String? from) {
    for (final s in transitions[from] ?? const <String>[]) {
      if (!destructive.contains(s)) return s;
    }
    return null;
  }

  static const Map<String, String> hints = {
    'invoices': 'Draft → Sent → Partly paid → Paid · Cancelled',
    'proposals': 'Draft → Sent → Accepted / Rejected',
    'leads': 'Inquiry → Discovery → Proposal → In Progress → Completed',
    'projects': 'Planning → In Progress → Review → Completed',
  };
}

/// "Update status" card showing only the valid next steps for [current].
/// Destructive targets (lost/cancelled/rejected) ask for confirmation.
class StatusFlowSection extends StatelessWidget {
  const StatusFlowSection({
    super.key,
    required this.metaMap,
    required this.transitions,
    required this.current,
    required this.onSelect,
    this.busy = false,
    this.flowKey,
  });

  final Map<String, StatusMeta> metaMap;
  final Map<String, List<String>> transitions;
  final String? current;
  final bool busy;
  final ValueChanged<String> onSelect;

  /// Key into [StatusFlow.hints] for the pipeline caption.
  final String? flowKey;

  Future<void> _pick(BuildContext context, String next) async {
    if (!StatusFlow.destructive.contains(next)) {
      onSelect(next);
      return;
    }
    final label = metaMap[next]?.label ?? next;
    final ok = await confirmStatus(context, label);
    if (ok == true) onSelect(next);
  }

  @override
  Widget build(BuildContext context) {
    final next = transitions[current] ?? const <String>[];
    final hint = flowKey == null ? null : StatusFlow.hints[flowKey];

    return SectionCard(
      title: 'Update status',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (hint != null) ...[
            Text(
              hint,
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 12.5,
                fontFamily: 'Satoshi',
              ),
            ),
            const SizedBox(height: 12),
          ],
          if (next.isEmpty)
            Text(
              'No further actions — this record is closed.',
              style: TextStyle(
                color: AppColors.textFaint,
                fontSize: 12,
                fontFamily: 'Satoshi',
              ),
            )
          else if (busy)
            Row(
              children: [
                SizedBox(
                  width: 14,
                  height: 14,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AppColors.accent,
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  'Updating status…',
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 12,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ],
            )
          else
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [for (final key in next) _chip(context, key)],
            ),
        ],
      ),
    );
  }

  Widget _chip(BuildContext context, String key) {
    final meta = metaMap[key];
    final destructive = StatusFlow.destructive.contains(key);
    final color = destructive
        ? AppColors.red
        : (meta?.color ?? AppColors.textMuted);
    return GestureDetector(
      onTap: busy ? null : () => _pick(context, key),
      child: Container(
        height: 36,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.08),
          borderRadius: AppRadius.pillAll,
        ),
        child: Text(
          meta?.label ?? key,
          style: TextStyle(
            color: color,
            fontSize: 13,
            fontWeight: FontWeight.w700,
            fontFamily: 'Satoshi',
          ),
        ),
      ),
    );
  }
}

/// Red confirm for a destructive status change (lost / cancelled / rejected).
Future<bool> confirmStatus(BuildContext context, String label) =>
    showConfirmDialog(
      context,
      title: 'Mark as $label?',
      message: 'The status changes to "$label". You can\'t move it back.',
      confirmLabel: 'Mark as $label',
      destructive: true,
      icon: LucideIcons.circle_x,
    );

/// Pipeline card (mockup "Lead detail"): current stage, "2 of 5 · A → Z"
/// and a segmented bar. Off-path states (lost, overdue…) tint the bar.
class PipelineProgress extends StatelessWidget {
  const PipelineProgress({
    super.key,
    required this.flowKey,
    required this.metaMap,
    required this.current,
    this.footer,
  });

  final String flowKey;
  final Map<String, StatusMeta> metaMap;
  final String? current;

  /// Optional line under the bar, e.g. [SentViewedLine].
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final order = StatusFlow.order[flowKey] ?? const <String>[];
    if (order.isEmpty) return const SizedBox.shrink();
    final idx = order.indexOf(current ?? '');
    final onPath = idx >= 0;
    final meta = Status.get(metaMap, current);
    final caption = onPath
        ? '${idx + 1} of ${order.length} · '
              '${metaMap[order.first]?.label} → ${metaMap[order.last]?.label}'
        : 'Off the pipeline';
    final offColor = meta.color;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: AppElevation.card,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                meta.label,
                style: TextStyle(
                  color: onPath ? AppColors.text : offColor,
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  fontFamily: 'Satoshi',
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  caption,
                  textAlign: TextAlign.right,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 11.5,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Semantics(
            label: onPath ? 'Step ${idx + 1} of ${order.length}' : caption,
            // Segments fill left to right; a status change fills or drains
            // from where the bar is now.
            child: TweenAnimationBuilder<double>(
              tween: Tween(
                begin: 0,
                end: (onPath ? idx + 1 : order.length).toDouble(),
              ),
              duration: AppMotion.reduce(context)
                  ? Duration.zero
                  : const Duration(milliseconds: 650),
              curve: AppMotion.emphasized,
              builder: (context, v, _) => Row(
                children: [
                  for (var i = 0; i < order.length; i++) ...[
                    if (i > 0) const SizedBox(width: 4),
                    Expanded(
                      child: Container(
                        height: 6,
                        decoration: BoxDecoration(
                          borderRadius: AppRadius.pillAll,
                          color: AppColors.overlay,
                        ),
                        alignment: Alignment.centerLeft,
                        child: FractionallySizedBox(
                          widthFactor: (v - i).clamp(0.0, 1.0),
                          heightFactor: 1,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              borderRadius: AppRadius.pillAll,
                              color: !onPath
                                  ? offColor.withValues(alpha: 0.25)
                                  : i < idx
                                  ? AppColors.accent
                                  : null,
                              gradient: onPath && i == idx
                                  ? LinearGradient(
                                      colors: [
                                        AppColors.accent,
                                        AppColors.accent.withValues(
                                          alpha: 0.45,
                                        ),
                                      ],
                                    )
                                  : null,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          if (footer != null) ...[
            const SizedBox(height: 12),
            Divider(height: 1, color: AppColors.borderSoft),
            const SizedBox(height: 10),
            footer!,
          ],
        ],
      ),
    );
  }
}

/// "● Sent Dec 3   ● Viewed Dec 4" — or "Not opened yet" while [awaiting].
/// Empty when nothing was sent.
class SentViewedLine extends StatelessWidget {
  const SentViewedLine({
    super.key,
    required this.sentAt,
    required this.viewedAt,
    required this.awaiting,
    this.center = false,
  });

  final String? sentAt;
  final String? viewedAt;

  /// Still waiting on the recipient (e.g. status "sent"): shows "Not opened yet".
  final bool awaiting;
  final bool center;

  @override
  Widget build(BuildContext context) {
    final parts = <(Color, String)>[
      if (sentAt != null) (AppColors.accent, 'Sent ${Fmt.shortDate(sentAt)}'),
      if (viewedAt != null)
        (AppColors.emerald, 'Viewed ${Fmt.shortDate(viewedAt)}')
      else if (awaiting)
        (AppColors.textFaint, 'Not opened yet'),
    ];
    if (parts.isEmpty || (sentAt == null && viewedAt == null)) {
      return const SizedBox.shrink();
    }
    return Wrap(
      alignment: center ? WrapAlignment.center : WrapAlignment.start,
      spacing: 14,
      runSpacing: 4,
      children: [
        for (final (color, text) in parts)
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 7,
                height: 7,
                decoration: BoxDecoration(color: color, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Text(
                text,
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 12.5,
                  fontFamily: 'Satoshi',
                ),
              ),
            ],
          ),
      ],
    );
  }
}

/// "Move to …" sheet: legal next steps (destructive ones red + confirmed),
/// then optional extra actions under "More". Calls [onSelect] with the
/// chosen status; extra actions run their own callbacks.
Future<void> showStatusSheet(
  BuildContext context, {
  required String title,
  required Map<String, StatusMeta> metaMap,
  required Map<String, List<String>> transitions,
  required String? current,
  required ValueChanged<String> onSelect,
  List<MenuAction> more = const [],

  /// False for statuses that are not a pipeline (e.g. clients).
  bool pipeline = true,

  /// Status one step back from [current], offered as an undo / reopen row.
  String? back,
}) async {
  final next = transitions[current] ?? const <String>[];
  final picked = await showAppSheet<Object>(
    context: context,
    builder: (ctx) {
      Widget row({
        required IconData icon,
        required Color color,
        required String label,
        String? sub,
        bool red = false,
        required VoidCallback onTap,
      }) => ListRow(
        leading: IconTile(icon, color: color),
        title: label,
        subtitle: sub,
        chevron: true,
        titleColor: red ? AppColors.red : null,
        onTap: onTap,
      );
      return SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SheetGrabber(),
              Text(
                title,
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  fontFamily: 'Satoshi',
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Now: ${Status.get(metaMap, current).label}',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 12.5,
                  fontFamily: 'Satoshi',
                ),
              ),
              const SizedBox(height: 14),
              if (next.isEmpty && back == null)
                Text(
                  'No further steps — this record is closed.',
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 13.5,
                    fontFamily: 'Satoshi',
                  ),
                )
              else
                ListGroup(
                  flat: true,
                  children: [
                    for (final k in next)
                      row(
                        icon: StatusFlow.destructive.contains(k)
                            ? LucideIcons.circle_x
                            : LucideIcons.arrow_right,
                        color: StatusFlow.destructive.contains(k)
                            ? AppColors.red
                            : Status.get(metaMap, k).color,
                        label: StatusFlow.destructive.contains(k)
                            ? 'Mark as ${Status.get(metaMap, k).label.toLowerCase()}'
                            : Status.get(metaMap, k).label,
                        sub: StatusFlow.destructive.contains(k)
                            ? 'Asks to confirm'
                            : pipeline &&
                                  k == StatusFlow.nextStep(transitions, current)
                            ? 'Next step in the pipeline'
                            : null,
                        red: StatusFlow.destructive.contains(k),
                        onTap: () => Navigator.pop(ctx, k),
                      ),
                    if (back != null)
                      row(
                        icon: LucideIcons.undo_2,
                        color: AppColors.textMuted,
                        label: StatusFlow.destructive.contains(current)
                            ? 'Reopen as ${Status.get(metaMap, back).label}'
                            : 'Back to ${Status.get(metaMap, back).label}',
                        sub: 'Undo a step',
                        onTap: () => Navigator.pop(ctx, back),
                      ),
                  ],
                ),
              if (more.isNotEmpty) ...[
                Padding(
                  padding: const EdgeInsets.fromLTRB(2, 18, 2, 8),
                  child: Text(
                    'More',
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                ),
                ListGroup(
                  flat: true,
                  children: [
                    for (final a in more)
                      row(
                        icon: a.icon,
                        color: a.destructive ? AppColors.red : AppColors.accent,
                        label: a.label,
                        red: a.destructive,
                        onTap: () => Navigator.pop(ctx, a),
                      ),
                  ],
                ),
              ],
            ],
          ),
        ),
      );
    },
  );
  if (!context.mounted || picked == null) return;
  if (picked is MenuAction) {
    picked.onSelected();
    return;
  }
  final status = picked as String;
  if (StatusFlow.destructive.contains(status)) {
    final ok = await confirmStatus(context, Status.get(metaMap, status).label);
    if (!ok) return;
  }
  onSelect(status);
}
