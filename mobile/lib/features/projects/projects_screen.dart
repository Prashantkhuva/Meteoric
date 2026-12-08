import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/data_cache.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/bulk_actions_bar.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/status_flow.dart';
import 'project_detail_screen.dart';
import 'project_form_screen.dart';

class ProjectsScreen extends StatefulWidget {
  const ProjectsScreen({super.key});

  @override
  State<ProjectsScreen> createState() => _ProjectsScreenState();
}

class _ProjectsScreenState extends State<ProjectsScreen> {
  static const _pageSize = 15;

  static const _statusOptions = [
    MapEntry('planning', 'Planning'),
    MapEntry('in_progress', 'In Progress'),
    MapEntry('review', 'Review'),
    MapEntry('completed', 'Completed'),
    MapEntry('on_hold', 'On Hold'),
    MapEntry('cancelled', 'Cancelled'),
  ];

  final _search = TextEditingController();
  Timer? _debounce;

  List<Map<String, dynamic>> _projects = [];
  int _total = 0;
  int _page = 1;
  String _status = 'all';
  String _sort = 'newest';
  bool _loading = true;
  Object? _error;

  final Set<int> _selected = {};
  bool _busy = false;
  bool _selectMode = false;

  bool get _selecting => _selectMode || _selected.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _load({bool silent = false}) async {
    // silent reloads only follow a write, so drop the cached copy first.
    if (silent) {
      DataCache.instance.invalidatePrefix('projects_');
      DataCache.instance.invalidate('overview');
    }
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final params = {
        'page': _page,
        'pageSize': _pageSize,
        'search': _search.text.trim(),
        'status': _status,
        'sort': _sort,
      };
      final cacheKey =
          'projects_${_page}_${_status}_${_sort}_${_search.text.trim()}';

      void apply(Map<String, dynamic>? data) {
        if (!mounted) return;
        setState(() {
          _projects = ((data?['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _total = (data?['total'] as num?)?.toInt() ?? 0;
          _selected.clear();
          _loading = false;
        });
      }

      final (cached, _) = await DataCache.instance.getOrFetch(
        key: cacheKey,
        fetch: () => ApiClient.instance.projectsList(params),
        ttl: const Duration(minutes: 5),
        onRevalidated: apply,
      );

      apply(cached);
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  void _onSearchChanged(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      _page = 1;
      _load();
    });
  }

  void _clearSearch() {
    _search.clear();
    _page = 1;
    _load();
  }

  int _id(Map<String, dynamic> row) => (row['id'] as num).toInt();

  Future<void> _runBulk(
    Future<Map<String, dynamic>> Function(int id) action,
  ) async {
    if (!mounted || _busy) return;
    setState(() => _busy = true);
    final ids = _selected.toList();
    final results = await Future.wait(
      ids.map((id) => action(id).then((_) => true).catchError((_) => false)),
      eagerError: false,
    );
    final failed = results.where((r) => !r).length;
    if (!mounted) return;
    setState(() {
      _busy = false;
      _selected.clear();
    });
    if (failed == 0) {
      Toast.success(context, 'Done');
    } else {
      Toast.error(context, 'Completed with $failed failures');
    }
    _load(silent: true);
  }

  Future<void> _bulkDelete() async {
    final ok = await confirmBulkDelete(
      context,
      count: _selected.length,
      label: 'projects',
    );
    if (!ok) return;
    await _runBulk(ApiClient.instance.projectDelete);
  }

  Future<void> _exportCsv() async {
    try {
      Toast.info(context, 'Exporting...');
      final all = <Map<String, dynamic>>[];
      for (var p = 1; p <= 100; p++) {
        final res = await ApiClient.instance.projectsList({
          'page': p,
          'pageSize': 100,
          'search': _search.text.trim(),
          'status': _status,
          'sort': _sort,
        });
        all.addAll(
          ((res['data'] as List?) ?? const []).map(
            (e) => (e as Map).cast<String, dynamic>(),
          ),
        );
        if (all.length >= ((res['total'] as num?)?.toInt() ?? 0)) break;
      }
      await CsvExport.share(
        filename: CsvExport.datedName('projects'),
        rows: [
          [
            'Name',
            'Client',
            'Budget',
            'Currency',
            'Status',
            'Deadline',
            'Created',
          ],
          ...all.map(
            (p) => [
              '${p['name'] ?? ''}',
              p['client'] is Map ? '${p['client']['name'] ?? ''}' : '',
              '${p['budget'] ?? ''}',
              '${p['currency'] ?? ''}',
              '${p['status'] ?? ''}',
              csvDate(p['deadline']),
              csvDate(p['created_at']),
            ],
          ),
        ],
      );
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return UnfocusOnTap(
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: 64,
          titleSpacing: _selecting ? 0 : 16,
          title: _selecting
              ? Text('${_selected.length} selected')
              : ScreenTitle('Projects', count: _loading ? null : _total),
          automaticallyImplyLeading: false,
          leading: _selecting
              ? IconButton(
                  tooltip: 'Cancel selection',
                  icon: Icon(LucideIcons.x, size: 20, color: AppColors.text),
                  onPressed: _exitSelect,
                )
              : null,
          actions: _selecting
              ? [
                  TextButton(
                    onPressed: () => setState(() {
                      if (_selected.length == _projects.length) {
                        _selected.clear();
                      } else {
                        _selected
                          ..clear()
                          ..addAll(_projects.map(_id));
                      }
                    }),
                    child: Text(
                      _selected.length == _projects.length &&
                              _projects.isNotEmpty
                          ? 'Clear all'
                          : 'Select all',
                    ),
                  ),
                  const SizedBox(width: 8),
                ]
              : [
                  MoreMenu(
                    actions: [
                      MenuAction(
                        'Select',
                        LucideIcons.list_checks,
                        () => setState(() => _selectMode = true),
                      ),
                      MenuAction(
                        'Export CSV',
                        LucideIcons.file_down,
                        _exportCsv,
                      ),
                      MenuAction('Refresh', LucideIcons.refresh_cw, _load),
                    ],
                  ),
                  const SizedBox(width: 4),
                ],
        ),
        body: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
              child: SearchField(
                controller: _search,
                hint: 'Search projects or clients',
                onChanged: _onSearchChanged,
                onClear: _clearSearch,
              ),
            ),
            FilterBar(
              title: 'Filter projects',
              groups: [
                FilterGroup(
                  key: 'status',
                  label: 'Status',
                  options: _statusOptions,
                ),
                FilterGroup(
                  key: 'sort',
                  label: 'Sort',
                  options: const [
                    MapEntry('newest', 'Newest'),
                    MapEntry('oldest', 'Oldest'),
                    MapEntry('title', 'Name A–Z'),
                    MapEntry('amount', 'Budget high–low'),
                    MapEntry('deadline', 'Deadline'),
                  ],
                ),
              ],
              values: {'status': _status, 'sort': _sort},
              onChanged: (v) {
                setState(() {
                  _status = v['status'] ?? 'all';
                  _sort = v['sort'] ?? 'newest';
                });
                _page = 1;
                _load();
              },
            ),
            Expanded(child: _buildList()),
          ],
        ),
        bottomNavigationBar: _selected.isNotEmpty
            ? BulkActionBar(
                count: _selected.length,
                busy: _busy,
                onClear: _exitSelect,
                onDelete: _bulkDelete,
                statusOptions: _statusOptions,
                onStatus: (s) =>
                    _runBulk((id) => ApiClient.instance.projectStatus(id, s)),
              )
            : (_total > _pageSize && !_selecting
                  ? PaginationBar(
                      page: _page,
                      total: _total,
                      pageSize: _pageSize,
                      onPageChanged: (p) {
                        setState(() => _page = p);
                        _load();
                      },
                    )
                  : null),
        floatingActionButton: _selecting
            ? null
            : AppFab(onPressed: _openForm, label: 'New project'),
      ),
    );
  }

  bool get _hasFilters => _status != 'all' || _search.text.trim().isNotEmpty;

  void _clearFilters() {
    _search.clear();
    setState(() {
      _status = 'all';
      _page = 1;
    });
    _load();
  }

  void _exitSelect() => setState(() {
    _selected.clear();
    _selectMode = false;
  });

  Widget _buildList() {
    if (_loading) return const SkeletonList();
    if (_error != null) return ErrorStateView(error: _error, onRetry: _load);
    if (_projects.isEmpty) {
      return _hasFilters
          ? EmptyState(
              title: 'No projects match',
              message: 'Nothing matches these filters or this search.',
              icon: LucideIcons.funnel_x,
              action: 'Clear filters',
              onAction: _clearFilters,
            )
          : EmptyState(
              title: 'No projects yet',
              message: 'Start a project for a client to track its stages.',
              icon: LucideIcons.folder_kanban,
              action: 'New project',
              onAction: _openForm,
            );
    }

    return RefreshIndicator(
      onRefresh: _load,
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
            sliver: SliverListGroup(
              itemCount: _projects.length,
              itemBuilder: (context, i) {
                final project = _projects[i];
                final id = _id(project);
                final isSelected = _selected.contains(id);
                return EntranceFade(
                  index: i,
                  child: ProjectRow(
                    project: project,
                    selected: isSelected,
                    selecting: _selecting,
                    onTap: () {
                      if (_selecting) {
                        setState(
                          () => isSelected
                              ? _selected.remove(id)
                              : _selected.add(id),
                        );
                      } else {
                        _openDetail(project);
                      }
                    },
                    onLongPress: () => setState(() => _selected.add(id)),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _openDetail(Map<String, dynamic> project) async {
    await Navigator.of(context)
        .push<bool>(AppMotion.page(ProjectDetailScreen(project: project)));
    if (!mounted) return;
    _load(silent: true);
  }

  Future<void> _openForm({Map<String, dynamic>? project}) async {
    final changed = await Navigator.of(context)
        .push<bool>(AppMotion.page(ProjectFormScreen(project: project)));
    if (!mounted) return;
    if (changed == true) _load(silent: true);
  }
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
  const ProjectRow({
    super.key,
    required this.project,
    required this.onTap,
    required this.onLongPress,
    this.selected = false,
    this.selecting = false,
  });

  final Map<String, dynamic> project;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final bool selected;
  final bool selecting;

  @override
  Widget build(BuildContext context) {
    final name = '${project['name'] ?? '—'}';
    final client = project['client'] is Map
        ? '${(project['client'] as Map)['name'] ?? ''}'
        : '';
    final status = Status.get(Status.projects, project['status']);
    final due = projectDueLabel(project);
    final budget = (project['budget'] as num?)?.toDouble();
    final small = TextStyle(
      color: AppColors.textMuted,
      fontSize: 12.5,
      fontFamily: 'Satoshi',
    );

    return ListRow(
      semanticLabel: 'Project: $name, ${status.label}',
      selected: selected,
      onTap: onTap,
      onLongPress: onLongPress,
      leading: selecting
          ? CheckMark(checked: selected)
          : IconTile(LucideIcons.folder_kanban),
      title: name,
      titleMaxLines: 2,
      subtitleWidget: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (client.isNotEmpty)
            Text(
              client,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: small,
            ),
          const SizedBox(height: 7),
          Row(
            children: [
              Expanded(child: _StageBar(status: '${project['status'] ?? ''}')),
              if (due != null) ...[
                const SizedBox(width: 8),
                Text(
                  due.$1,
                  style: small.copyWith(
                    fontSize: 12,
                    color: due.$2 ? AppColors.red : AppColors.textMuted,
                    fontWeight: due.$2 ? FontWeight.w700 : null,
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
      trailing: RowEnd(
        top: StatusBadge(meta: status),
        caption: budget != null && budget > 0
            ? Fmt.compactMoney(
                budget,
                currency: '${project['currency'] ?? 'INR'}',
              )
            : null,
      ),
    );
  }
}

/// Four short segments for Planning → In Progress → Review → Completed,
/// filled up to the current stage. On hold / cancelled show muted.
class _StageBar extends StatelessWidget {
  const _StageBar({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final order = StatusFlow.order['projects']!;
    final at = order.indexOf(status);
    final paused = at < 0;
    return Row(
      children: [
        for (var i = 0; i < order.length; i++) ...[
          if (i > 0) const SizedBox(width: 3),
          Expanded(
            child: Container(
              height: 4,
              decoration: BoxDecoration(
                color: !paused && i <= at
                    ? (status == 'completed'
                          ? AppColors.emerald
                          : AppColors.accent)
                    : AppColors.overlay,
                borderRadius: AppRadius.pillAll,
              ),
            ),
          ),
        ],
      ],
    );
  }
}
