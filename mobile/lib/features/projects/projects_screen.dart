import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/list_page.dart';
import '../../shared/widgets/status_flow.dart';
import 'project_detail_screen.dart';
import 'project_form_screen.dart';

class ProjectsScreen extends StatefulWidget {
  const ProjectsScreen({super.key});

  @override
  State<ProjectsScreen> createState() => _ProjectsScreenState();
}

class _ProjectsScreenState extends State<ProjectsScreen> {
  late final _list = PagedList(
    cacheKey: 'projects_',
    fetch: ApiClient.instance.projectsList,
  );

  @override
  void dispose() {
    _list.dispose();
    super.dispose();
  }

  void _open(Widget screen) =>
      Navigator.of(context).push(AppMotion.page<Object?>(screen));

  @override
  Widget build(BuildContext context) => ListPage(
    list: _list,
    title: 'Projects',
    noun: 'projects',
    searchHint: 'Project name',
    filters: const [
      FilterGroup(
        key: 'status',
        label: 'Status',
        options: [
          MapEntry('planning', 'Planning'),
          MapEntry('in_progress', 'In progress'),
          MapEntry('review', 'Review'),
          MapEntry('completed', 'Completed'),
          MapEntry('on_hold', 'On hold'),
          MapEntry('cancelled', 'Cancelled'),
        ],
      ),
      FilterGroup(
        key: 'sort',
        label: 'Sort',
        options: [
          MapEntry('newest', 'Newest'),
          MapEntry('oldest', 'Oldest'),
          MapEntry('title', 'Name'),
          MapEntry('amount', 'Budget'),
          MapEntry('deadline', 'Deadline'),
        ],
      ),
    ],
    row: (project, state) => ProjectRow(project: project, state: state),
    onOpen: (project) => _open(ProjectDetailScreen(project: project)),
    onAdd: () => _open(const ProjectFormScreen()),
    addLabel: 'New project',
    emptyTitle: 'No projects yet',
    emptyMessage: 'Start a project for a client to track its stages.',
    emptyIcon: LucideIcons.folder_kanban,
    onDelete: ApiClient.instance.projectDelete,
    onStatus: ApiClient.instance.projectStatus,
    csv: CsvSpec('projects', {
      'Name': (p) => p['name'],
      'Client': (p) => p['client'] is Map ? p['client']['name'] : '',
      'Budget': (p) => p['budget'],
      'Currency': (p) => p['currency'],
      'Status': (p) => p['status'],
      'Deadline': (p) => csvDate(p['deadline']),
      'Created': (p) => csvDate(p['created_at']),
    }),
  );
}

/// Deadline as a countdown: "5 days left", "Due today", "3 days late".
/// Returns null when there is no deadline or the project is closed.
(String, bool late)? projectDueLabel(Map<String, dynamic> p) {
  final status = '${p['status'] ?? ''}';
  if (status == 'completed' || status == 'cancelled') return null;
  final d = DateTime.tryParse('${p['deadline'] ?? ''}');
  if (d == null) return null;
  final now = DateTime.now();
  final days = DateTime(
    d.year,
    d.month,
    d.day,
  ).difference(DateTime(now.year, now.month, now.day)).inDays;
  if (days < 0) return ('${-days} day${days == -1 ? '' : 's'} late', true);
  if (days == 0) return ('Due today', true);
  return ('$days day${days == 1 ? '' : 's'} left', false);
}

class ProjectRow extends StatelessWidget {
  const ProjectRow({super.key, required this.project, required this.state});

  final Json project;
  final RowState state;

  @override
  Widget build(BuildContext context) {
    final name = '${project['name'] ?? 'Untitled'}';
    final client = project['client'] is Map
        ? '${(project['client'] as Map)['name'] ?? ''}'
        : '';
    final status = Status.get(Status.projects, project['status'] as String?);
    final due = projectDueLabel(project);
    final budget = project['budget'];
    final order = StatusFlow.order['projects']!;
    return RecordRow(
      semanticLabel: 'Project: $name, ${status.label}',
      state: state,
      leading: ClientSwatch(
        id: project['client_id'],
        name: client.isEmpty ? name : client,
      ),
      title: name,
      end: budget is num && budget > 0
          ? Fmt.compactMoney(
              budget,
              currency: '${project['currency'] ?? 'INR'}',
            )
          : null,
      subtitle: client,
      note: due?.$1 ?? '',
      noteColor: due != null && due.$2 ? AppColors.red : null,
      tail: StatusBadge(meta: status),
      // On hold and cancelled are off the path: the meter stays empty.
      meter: StepMeter(
        done: order.indexOf('${project['status']}') + 1,
        total: order.length,
        color: project['status'] == 'completed' ? AppColors.emerald : null,
      ),
    );
  }
}
