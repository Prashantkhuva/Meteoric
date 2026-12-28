import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';
import '../../shared/widgets/list_kit.dart';

/// One line for a client's roll-up, e.g. "2/3 done · Your move: Countersign the contract".
/// Empty when the client has no projects yet. The server works it out (src/lib/journey.ts).
String rollupSummary(Map<String, dynamic>? r) {
  if (r == null) return '';
  final projects = (r['projects'] as num?)?.toInt() ?? 0;
  if (projects == 0) return '';
  final finished = (r['finished'] as num?)?.toInt() ?? 0;
  final next = r['next'];
  if (next is! Map) return 'All $projects done';
  final turn = next['turn'] == 'you' ? 'Your move' : 'Waiting';
  return '$finished/$projects done · $turn: ${next['label']}';
}

/// Journey section of the client page: what is done and what is left, per project.
class JourneySection extends StatelessWidget {
  const JourneySection({
    super.key,
    required this.journeys,
    required this.rollup,
    required this.onAction,
  });

  final List<Map<String, dynamic>> journeys;
  final Map<String, dynamic>? rollup;

  /// Called with the journey whose next-step button was tapped.
  final void Function(Map<String, dynamic> journey) onAction;

  @override
  Widget build(BuildContext context) {
    if (journeys.isEmpty) return const SizedBox.shrink();
    final summary = rollupSummary(rollup);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionHead('Journey'),
        if (summary.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(2, 0, 2, 10),
            child: Text(
              summary,
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 13,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
        for (final j in journeys)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: _JourneyCard(journey: j, onTap: () => onAction(j)),
          ),
      ],
    );
  }
}

class _JourneyCard extends StatelessWidget {
  const _JourneyCard({required this.journey, required this.onTap});

  final Map<String, dynamic> journey;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final steps = ((journey['steps'] as List?) ?? const [])
        .map((e) => (e as Map).cast<String, dynamic>())
        .toList();
    final done = (journey['done'] as num?)?.toInt() ?? 0;
    final total = (journey['total'] as num?)?.toInt() ?? steps.length;
    final next = journey['next'] as Map?;
    final mine = next?['turn'] == 'you';
    return Semantics(
      button: true,
      label:
          'Project ${journey['name']}, $done of $total steps done. Open project',
      child: Material(
        color: AppColors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
          side: BorderSide(color: AppColors.borderSoft),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.lg),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        '${journey['name'] ?? 'Project'}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppColors.text,
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ),
                    Text(
                      '$done/$total',
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 13,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                ClipRRect(
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                  child: LinearProgressIndicator(
                    value: total == 0 ? 0 : done / total,
                    minHeight: 4,
                    backgroundColor: AppColors.borderSoft,
                    color: done == total ? AppColors.emerald : AppColors.accent,
                  ),
                ),
                const SizedBox(height: 12),
                for (final s in steps) _StepRow(step: s),
                if (next != null) ...[
                  const SizedBox(height: 10),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: mine ? AppColors.tint : AppColors.inputFill,
                      borderRadius: BorderRadius.circular(AppRadius.md),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${mine ? 'Your move' : 'Waiting on client'}: ${next['label']}',
                            style: TextStyle(
                              color: AppColors.text,
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              fontFamily: 'Satoshi',
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          switch (next['action']) {
                            'new_invoice' => 'Create invoice',
                            'invoice' => 'Open invoice',
                            _ => 'Open project',
                          },
                          style: TextStyle(
                            color: AppColors.accent,
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            fontFamily: 'Satoshi',
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _StepRow extends StatelessWidget {
  const _StepRow({required this.step});

  final Map<String, dynamic> step;

  @override
  Widget build(BuildContext context) {
    final state = '${step['state']}';
    final done = state == 'done';
    final current = state == 'current';
    final detail = step['detail'] as String?;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Icon(
            done
                ? LucideIcons.circle_check
                : current
                ? LucideIcons.circle_dot
                : LucideIcons.circle,
            size: 18,
            color: done
                ? AppColors.emerald
                : current
                ? AppColors.accent
                : AppColors.textFaint,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              detail == null
                  ? '${step['label']}'
                  : '${step['label']} · $detail',
              style: TextStyle(
                color: done
                    ? AppColors.textMuted
                    : current
                    ? AppColors.text
                    : AppColors.textFaint,
                fontSize: 13.5,
                fontWeight: current ? FontWeight.w600 : FontWeight.w400,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
        ],
      ),
    );
  }
}
