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
import 'client_detail_screen.dart';
import 'client_form_screen.dart';
import 'journey_widgets.dart';

class ClientsScreen extends StatefulWidget {
  const ClientsScreen({super.key});

  @override
  State<ClientsScreen> createState() => _ClientsScreenState();
}

class _ClientsScreenState extends State<ClientsScreen> {
  static const _pageSize = 15;

  static const _statusOptions = [
    MapEntry('onboarding', 'Onboarding'),
    MapEntry('active', 'Active'),
    MapEntry('at_risk', 'At Risk'),
    MapEntry('inactive', 'Inactive'),
    MapEntry('churned', 'Churned'),
  ];

  /// Filter-only entries: journey filters the server works out, then the real statuses.
  /// Kept apart from [_statusOptions], which the bulk "set status" sheet also uses.
  static const _filterOptions = [
    MapEntry('move_you', 'Your move'),
    MapEntry('move_client', 'Waiting on client'),
    ..._statusOptions,
  ];

  final _search = TextEditingController();
  Timer? _debounce;

  List<Map<String, dynamic>> _clients = [];

  /// Journey roll-up per client id; filled after the list shows, so a slow or failed call costs nothing.
  Map<int, Map<String, dynamic>> _rollups = {};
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
      DataCache.instance.invalidatePrefix('clients_');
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
          'clients_${_page}_${_status}_${_sort}_${_search.text.trim()}';

      final (cached, isStale) = await DataCache.instance.getOrFetch(
        key: cacheKey,
        fetch: () => ApiClient.instance.clientsList(params),
        ttl: const Duration(minutes: 5),
      );

      if (mounted) {
        setState(() {
          _clients = ((cached?['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _total = (cached?['total'] as num?)?.toInt() ?? 0;
          _selected.clear();
          _loading = false;
        });
        _loadRollups();
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  Future<void> _loadRollups() async {
    final ids = [for (final c in _clients) _id(c)];
    if (ids.isEmpty) return;
    try {
      final res = await ApiClient.instance.clientRollups(ids);
      final map = (res['rollups'] as Map?) ?? const {};
      if (!mounted) return;
      setState(() {
        _rollups = {
          for (final e in map.entries)
            int.parse('${e.key}'): (e.value as Map).cast<String, dynamic>(),
        };
      });
    } catch (_) {
      // Extra context only; the rows still work without it.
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
      label: 'clients',
    );
    if (!ok) return;
    await _runBulk(ApiClient.instance.clientDelete);
  }

  Future<void> _exportCsv() async {
    try {
      Toast.info(context, 'Exporting...');
      final all = <Map<String, dynamic>>[];
      for (var p = 1; p <= 100; p++) {
        final res = await ApiClient.instance.clientsList({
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
        filename: CsvExport.datedName('clients'),
        rows: [
          ['Name', 'Email', 'Phone', 'Company', 'Status', 'Created'],
          ...all.map(
            (c) => [
              '${c['name'] ?? ''}',
              '${c['email'] ?? ''}',
              '${c['phone'] ?? ''}',
              '${c['company'] ?? ''}',
              '${c['status'] ?? ''}',
              csvDate(c['created_at']),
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
              : ScreenTitle('Clients', count: _loading ? null : _total),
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
                      if (_selected.length == _clients.length) {
                        _selected.clear();
                      } else {
                        _selected
                          ..clear()
                          ..addAll(_clients.map(_id));
                      }
                    }),
                    child: Text(
                      _selected.length == _clients.length && _clients.isNotEmpty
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
                hint: 'Search name, email, company',
                onChanged: _onSearchChanged,
                onClear: _clearSearch,
              ),
            ),
            FilterBar(
              title: 'Filter clients',
              groups: [
                FilterGroup(
                  key: 'status',
                  label: 'Status',
                  options: _filterOptions,
                ),
                FilterGroup(
                  key: 'sort',
                  label: 'Sort',
                  options: const [
                    MapEntry('newest', 'Newest'),
                    MapEntry('oldest', 'Oldest'),
                    MapEntry('name', 'Name A–Z'),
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
                    _runBulk((id) => ApiClient.instance.clientStatus(id, s)),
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
            : AppFab(onPressed: _openForm, label: 'New client'),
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
    if (_clients.isEmpty) {
      return _hasFilters
          ? EmptyState(
              title: 'No clients match',
              message: 'Nothing matches these filters or this search.',
              icon: LucideIcons.funnel_x,
              action: 'Clear filters',
              onAction: _clearFilters,
            )
          : EmptyState(
              title: 'No clients yet',
              message:
                  'Add a client to start projects and send invoices to them.',
              icon: LucideIcons.users,
              action: 'Add a client',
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
              itemCount: _clients.length,
              itemBuilder: (context, i) {
                final client = _clients[i];
                final id = _id(client);
                final isSelected = _selected.contains(id);
                return EntranceFade(
                  index: i,
                  child: _ClientRow(
                    client: client,
                    rollup: _rollups[id],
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
                        _openDetail(client);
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

  Future<void> _openDetail(Map<String, dynamic> client) async {
    await Navigator.of(context)
        .push(AppMotion.page(ClientDetailScreen(client: client)));
    if (!mounted) return;
    _load(silent: true);
  }

  Future<void> _openForm({Map<String, dynamic>? client}) async {
    final changed = await Navigator.of(context)
        .push<bool>(AppMotion.page(ClientFormScreen(client: client)));
    if (!mounted) return;
    if (changed == true) _load(silent: true);
  }
}

class _ClientRow extends StatelessWidget {
  const _ClientRow({
    required this.client,
    required this.onTap,
    required this.onLongPress,
    this.rollup,
    this.selected = false,
    this.selecting = false,
  });

  final Map<String, dynamic> client;
  final Map<String, dynamic>? rollup;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final bool selected;
  final bool selecting;

  @override
  Widget build(BuildContext context) {
    final name = '${client['name'] ?? '—'}';
    final company = '${client['company'] ?? ''}'.trim();
    final email = '${client['email'] ?? ''}'.trim();
    final status = Status.get(Status.clients, client['status']);
    final sub = company.isNotEmpty && company != name ? company : email;
    final progress = rollupSummary(rollup);

    return ListRow(
      semanticLabel: 'Client: $name, ${status.label}',
      selected: selected,
      onTap: onTap,
      onLongPress: onLongPress,
      leading: selecting ? CheckMark(checked: selected) : Avatar(name),
      title: name,
      subtitle: [sub, progress].where((s) => s.isNotEmpty).join('\n'),
      subtitleMaxLines: 2,
      trailing: RowEnd(
        top: StatusBadge(meta: status),
        caption: 'Added ${Fmt.timeAgo(client['created_at'] as String?)}',
      ),
    );
  }
}
