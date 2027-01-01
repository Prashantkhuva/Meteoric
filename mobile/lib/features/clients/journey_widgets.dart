import 'package:flutter/material.dart';

import '../../shared/widgets/detail_kit.dart';
import '../../shared/widgets/list_kit.dart';

/// The journey the client page leads with: one that waits on us if there is
/// one, else the first that is still running. Null when all work is done.
Map<String, dynamic>? leadingJourney(List<Map<String, dynamic>> journeys) {
  final open = journeys.where((j) => j['next'] is Map);
  return open.where((j) => (j['next'] as Map)['turn'] == 'you').firstOrNull ??
      open.firstOrNull;
}

String journeyActionLabel(Map<String, dynamic> journey) =>
    switch ((journey['next'] as Map?)?['action']) {
      'new_invoice' => 'Create invoice',
      'invoice' => 'Open invoice',
      _ => 'Open project',
    };

/// What is done and what is left, per project.
class JourneySection extends StatelessWidget {
  const JourneySection({
    super.key,
    required this.journeys,
    required this.onAction,
  });

  final List<Map<String, dynamic>> journeys;

  /// Called with the journey whose next-step button was tapped.
  final void Function(Map<String, dynamic> journey) onAction;

  @override
  Widget build(BuildContext context) {
    if (journeys.isEmpty) return const SizedBox.shrink();
    final lead = leadingJourney(journeys);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final j in journeys) ...[
          SectionHead(
            journeys.length == 1 ? 'Journey' : '${j['name'] ?? 'Project'}',
            action: '${j['done'] ?? 0} of ${j['total'] ?? 0} done',
          ),
          if (j['next'] is Map) ...[
            _path(j),
            // The leading journey has its button at the top of the page.
            if (j != lead)
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: () => onAction(j),
                  child: Text(journeyActionLabel(j)),
                ),
              ),
          ],
        ],
      ],
    );
  }

  Widget _path(Map<String, dynamic> j) {
    final steps = [for (final s in (j['steps'] as List?) ?? const []) s as Map];
    // Done steps first in the list; the server marks one step as current.
    final at = steps.indexWhere((s) => s['state'] != 'done');
    return StepPath(
      steps: [for (final s in steps) ('${s['label']}', s['detail'] as String?)],
      current: at < 0 ? steps.length : at,
    );
  }
}
