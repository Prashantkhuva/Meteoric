import 'dart:async';
import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/data_cache.dart';
import '../../core/formatters.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/bulk_actions_bar.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../lead_search/lead_search_screen.dart';
import 'lead_detail_screen.dart';
import 'lead_form_screen.dart';

class LeadsScreen extends StatefulWidget {
  const LeadsScreen({super.key});

  @override
  State<LeadsScreen> createState() => _LeadsScreenState();
}

class _LeadsScreenState extends State<LeadsScreen> {
  static const _pageSize = 15;

  static const _statusOptions = [
    MapEntry('inquiry', 'Inquiry'),
    MapEntry('discovery', 'Discovery'),
    MapEntry('proposal', 'Proposal'),
    MapEntry('in_progress', 'In Progress'),
    MapEntry('completed', 'Completed'),
    MapEntry('lost', 'Lost'),
  ];

  final _search = TextEditingController();
  final _searchFocus = FocusNode();

  List<Map<String, dynamic>> _leads = [];
  Map<int, Map<String, dynamic>> _decisions = {};
  int _total = 0;

  /// Leads per status for the chips; null until the API sends it.
  Map<String, int>? _statusCounts;
  int _page = 1;
  String _status = 'all';
  String _source = 'all';
  String _score = 'all';
  String _sort = 'newest';
  bool _loading = true;
  Object? _error;
  Timer? _debounce;

  final Set<int> _selected = {};
  bool _busy = false;

  bool _selectMode = false;
  bool _canSearchLeads = false;

  bool get _selecting => _selectMode || _selected.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _load();
    _loadRole();
  }

  Future<void> _loadRole() async {
    final role = await AuthService.myRole;
    if (mounted) {
      setState(
        () => _canSearchLeads = const {
          'admin',
          'superadmin',
        }.contains(role?['role']),
      );
    }
  }

  @override
  void dispose() {
    _search.dispose();
    _searchFocus.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _load({bool silent = false}) async {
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
        'score': _score,
        'source': _source,
        'sort': _sort,
        'withCounts': true,
      };
      final cacheKey =
          'leads_${_page}_${_status}_${_score}_${_source}_${_sort}_${_search.text.trim()}';

      final (cached, isStale) = await DataCache.instance.getOrFetch(
        key: cacheKey,
        fetch: () => ApiClient.instance.leadsList(params),
        ttl: const Duration(minutes: 5),
      );

      if (mounted) {
        setState(() {
          _leads = ((cached?['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _total = (cached?['total'] as num?)?.toInt() ?? 0;
          final counts = cached?['statusCounts'];
          if (counts is Map) {
            _statusCounts = {
              for (final e in counts.entries)
                '${e.key}': (e.value as num).toInt(),
            };
            _statusCounts!['all'] = _statusCounts!.values.fold(
              0,
              (a, b) => a + b,
            );
          }
          _selected.clear();
          _loading = false;
        });
        _loadDecisions();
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

  void _invalidateLeads() {
    DataCache.instance.invalidatePrefix('leads');
    DataCache.instance.invalidate('overview');
  }

  Future<void> _refresh() async {
    _invalidateLeads();
    await _load();
  }

  Future<void> _reload({bool silent = false}) async {
    _invalidateLeads();
    await _load(silent: silent);
  }

  int _id(Map<String, dynamic> row) => (row['id'] as num).toInt();

  Future<void> _loadDecisions() async {
    final ids = _leads.map(_id).toList();
    if (ids.isEmpty) return;
    try {
      final res = await ApiClient.instance.decisionsLatestForLeads(ids);
      final data = (res['data'] as Map?) ?? const {};
      final map = <int, Map<String, dynamic>>{};
      data.forEach((key, value) {
        final id = int.tryParse(key.toString());
        if (id != null && value is Map) {
          map[id] = value.cast<String, dynamic>();
        }
      });
      if (mounted) setState(() => _decisions = map);
    } catch (_) {
      // Badge is optional; failures stay silent.
    }
  }

  Future<void> _bulkDelete() async {
    if (_busy) return;
    final ok = await confirmBulkDelete(context, count: _selected.length);
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    final ids = _selected.toList();
    final results = await Future.wait(
      ids.map(
        (id) => ApiClient.instance
            .leadDelete(id)
            .then((_) => true)
            .catchError((_) => false),
      ),
      eagerError: false,
    );
    final failed = results.where((r) => !r).length;
    if (!mounted) return;
    setState(() {
      _busy = false;
      _selected.clear();
    });
    if (failed == 0) {
      Toast.success(context, 'Deleted successfully');
    } else {
      Toast.error(context, 'Deleted with $failed failures');
    }
    _reload(silent: true);
  }

  Future<void> _bulkStatus(String status) async {
    if (_busy) return;
    setState(() => _busy = true);
    final ids = _selected.toList();
    final results = await Future.wait(
      ids.map(
        (id) => ApiClient.instance
            .leadStatus(id, status)
            .then((_) => true)
            .catchError((_) => false),
      ),
      eagerError: false,
    );
    final failed = results.where((r) => !r).length;
    if (!mounted) return;
    setState(() {
      _busy = false;
      _selected.clear();
    });
    if (failed == 0) {
      Toast.success(context, 'Status updated');
    } else {
      Toast.error(context, '$failed failed');
    }
    _reload(silent: true);
  }

  Future<List<Map<String, dynamic>>> _fetchAll() async {
    final all = <Map<String, dynamic>>[];
    const pageCap = 100;
    for (var p = 1; p <= pageCap; p++) {
      final res = await ApiClient.instance.leadsList({
        'page': p,
        'pageSize': 100,
        'search': _search.text.trim(),
        'status': _status,
        'score': _score,
        'source': _source,
        'sort': _sort,
      });
      all.addAll(
        ((res['data'] as List?) ?? const []).map(
          (e) => (e as Map).cast<String, dynamic>(),
        ),
      );
      final total = (res['total'] as num?)?.toInt() ?? 0;
      if (all.length >= total) break;
    }
    return all;
  }

  Future<void> _exportCsv() async {
    try {
      Toast.info(context, 'Exporting...');
      final rows = await _fetchAll();
      final csv = [
        [
          'Name',
          'Email',
          'Phone',
          'Company',
          'Services',
          'Budget',
          'Currency',
          'Source',
          'Score',
          'Status',
          'Created',
        ],
        ...rows.map(
          (l) => [
            '${l['name'] ?? ''}',
            '${l['email'] ?? ''}',
            '${l['phone'] ?? ''}',
            '${l['company'] ?? ''}',
            '${l['services'] ?? ''}',
            '${l['budget'] ?? ''}',
            '${l['currency'] ?? ''}',
            '${l['source'] ?? ''}',
            '${l['ai_score'] ?? ''}',
            '${l['status'] ?? ''}',
            csvDate(l['created_at']),
          ],
        ),
      ];
      await CsvExport.share(filename: CsvExport.datedName('leads'), rows: csv);
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    }
  }

  Future<void> _importCsv() async {
    try {
      final picked = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['csv'],
        withData: true,
      );
      final file = picked?.files.singleOrNull;
      if (file == null || file.bytes == null) return;
      final text = utf8.decode(file.bytes!, allowMalformed: true);
      final table = parseCsv(text);
      if (table.length < 2) {
        throw Exception('CSV has no data rows');
      }
      final headers = table.first.map((h) => h.trim().toLowerCase()).toList();
      final rows = <Map<String, dynamic>>[];
      for (final cells in table.skip(1)) {
        final row = <String, dynamic>{};
        for (var i = 0; i < headers.length && i < cells.length; i++) {
          row[headers[i]] = cells[i].trim();
        }
        rows.add(row);
      }
      if (!mounted) return;
      Toast.info(context, 'Importing ${rows.length} rows...');
      final res = await ApiClient.instance.leadsImport(rows);
      if (!mounted) return;
      final errors = (res['errors'] as List?) ?? const [];
      final imported = (res['imported'] as num?)?.toInt() ?? 0;
      if (errors.isEmpty) {
        Toast.success(context, 'Imported $imported leads');
      } else {
        Toast.info(context, 'Imported $imported · ${errors.length} skipped');
      }
      _reload();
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
              : ScreenTitle('Leads', count: _loading ? null : _total),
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
                      if (_selected.length == _leads.length) {
                        _selected.clear();
                      } else {
                        _selected
                          ..clear()
                          ..addAll(_leads.map(_id));
                      }
                    }),
                    child: Text(
                      _selected.length == _leads.length && _leads.isNotEmpty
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
                      MenuAction('Import CSV', LucideIcons.file_up, _importCsv),
                      MenuAction(
                        'Export CSV',
                        LucideIcons.file_down,
                        _exportCsv,
                      ),
                      if (_canSearchLeads)
                        MenuAction(
                          'Find new leads',
                          LucideIcons.scan_search,
                          () => Navigator.of(context)
                              .push(AppMotion.page(const LeadSearchScreen())),
                          dividerBefore: true,
                        ),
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
                focusNode: _searchFocus,
                hint: 'Search name, email, company',
                onChanged: _onSearchChanged,
                onClear: _clearSearch,
              ),
            ),
            FilterBar(
              title: 'Filter leads',
              counts: _statusCounts,
              groups: [
                FilterGroup(
                  key: 'status',
                  label: 'Status',
                  options: _statusOptions,
                ),
                FilterGroup(
                  key: 'score',
                  label: 'Score',
                  options: const [
                    MapEntry('hot', 'Hot'),
                    MapEntry('warm', 'Warm'),
                    MapEntry('cold', 'Cold'),
                    MapEntry('scored', 'Scored'),
                    MapEntry('unscored', 'Unscored'),
                  ],
                ),
                FilterGroup(
                  key: 'source',
                  label: 'Source',
                  options: const [
                    MapEntry('website', 'Website'),
                    MapEntry('cal.com', 'Cal.com'),
                    MapEntry('manual', 'Manual'),
                    MapEntry('csv_import', 'CSV'),
                    MapEntry('whatsapp', 'WhatsApp'),
                    MapEntry('other', 'Other'),
                  ],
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
              values: {
                'status': _status,
                'score': _score,
                'source': _source,
                'sort': _sort,
              },
              onChanged: (v) {
                setState(() {
                  _status = v['status'] ?? 'all';
                  _score = v['score'] ?? 'all';
                  _source = v['source'] ?? 'all';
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
                onStatus: _bulkStatus,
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
            : AppFab(onPressed: _openForm, label: 'New lead'),
      ),
    );
  }

  bool get _hasFilters =>
      _status != 'all' ||
      _score != 'all' ||
      _source != 'all' ||
      _search.text.trim().isNotEmpty;

  void _clearFilters() {
    _search.clear();
    setState(() {
      _status = 'all';
      _score = 'all';
      _source = 'all';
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
    if (_leads.isEmpty) {
      return _hasFilters
          ? EmptyState(
              title: 'No leads match',
              message: 'Nothing matches these filters or this search.',
              icon: LucideIcons.funnel_x,
              action: 'Clear filters',
              onAction: _clearFilters,
            )
          : EmptyState(
              title: 'No leads yet',
              message:
                  'Leads from your website, Cal.com and imports show here.',
              icon: LucideIcons.user_search,
              action: 'Add a lead',
              onAction: _openForm,
              secondaryAction: _canSearchLeads ? 'Find leads by city' : null,
              onSecondary: () =>
                  Navigator.of(context)
                      .push(AppMotion.page(const LeadSearchScreen())),
            );
    }

    return RefreshIndicator(
      onRefresh: _refresh,
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
            sliver: SliverListGroup(
              itemCount: _leads.length,
              itemBuilder: (context, i) {
                final lead = _leads[i];
                final id = _id(lead);
                final isSelected = _selected.contains(id);
                return EntranceFade(
                  index: i,
                  child: _LeadRow(
                    lead: lead,
                    decision: _decisions[id],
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
                        _openDetail(lead);
                      }
                    },
                    onLongPress: () {
                      Haptic.tap();
                      setState(() => _selected.add(id));
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _openDetail(Map<String, dynamic> lead) async {
    await Navigator.of(context)
        .push(AppMotion.page(LeadDetailScreen(lead: lead)));
    if (!mounted) return;
    _reload(silent: true);
  }

  Future<void> _openForm({Map<String, dynamic>? lead}) async {
    final changed = await Navigator.of(
      context,
    ).push<Map<String, dynamic>?>(AppMotion.page(LeadFormScreen(lead: lead)));
    if (!mounted) return;
    if (changed != null) _reload(silent: true);
  }
}

class _LeadRow extends StatelessWidget {
  const _LeadRow({
    required this.lead,
    required this.onTap,
    required this.onLongPress,
    this.decision,
    this.selected = false,
    this.selecting = false,
  });

  final Map<String, dynamic> lead;
  final Map<String, dynamic>? decision;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final bool selected;
  final bool selecting;

  @override
  Widget build(BuildContext context) {
    final name = '${lead['name'] ?? '—'}';
    final company = '${lead['company'] ?? ''}'.trim();
    final email = '${lead['email'] ?? ''}'.trim();
    final source = lead['source'] == null
        ? null
        : Status.get(Status.leadSources, lead['source']).label;
    final quality = decision?['result']?['quality'] as String?;
    final sub = [
      company.isNotEmpty ? company : email,
      ?source,
      if (quality != null && quality.isNotEmpty) 'AI $quality',
    ].where((e) => e.isNotEmpty).join(' · ');
    final status = Status.get(Status.leads, lead['status']);
    final score = lead['ai_score'];

    return ListRow(
      semanticLabel: 'Lead: $name, ${status.label}',
      selected: selected,
      onTap: onTap,
      onLongPress: onLongPress,
      leading: selecting ? CheckMark(checked: selected) : Avatar(name),
      title: name,
      subtitle: sub.isEmpty ? Fmt.timeAgo(lead['created_at'] as String?) : sub,
      trailing: RowEnd(
        top: StatusBadge(meta: status),
        bottom: ScoreTag(
          category: lead['ai_category'] as String?,
          score: score is num ? score : null,
        ),
      ),
    );
  }
}
