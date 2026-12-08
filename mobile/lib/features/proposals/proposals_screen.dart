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
import '../../shared/widgets/rolling_number.dart';
import 'proposal_detail_screen.dart';
import 'proposal_form_screen.dart';

class ProposalsScreen extends StatefulWidget {
  const ProposalsScreen({super.key});

  @override
  State<ProposalsScreen> createState() => _ProposalsScreenState();
}

class _ProposalsScreenState extends State<ProposalsScreen> {
  static const _pageSize = 15;

  static const _statusOptions = [
    MapEntry('draft', 'Draft'),
    MapEntry('sent', 'Sent'),
    MapEntry('viewed', 'Viewed'),
    MapEntry('accepted', 'Accepted'),
    MapEntry('rejected', 'Rejected'),
  ];

  final _search = TextEditingController();
  Timer? _debounce;

  List<Map<String, dynamic>> _proposals = [];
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

  bool get _hasFilters => _status != 'all' || _search.text.trim().isNotEmpty;

  void _exitSelect() => setState(() {
    _selected.clear();
    _selectMode = false;
  });

  void _clearFilters() {
    _search.clear();
    setState(() => _status = 'all');
    _page = 1;
    _load();
  }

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
      DataCache.instance.invalidatePrefix('proposals_');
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
          'proposals_${_page}_${_status}_${_sort}_${_search.text.trim()}';

      final (cached, isStale) = await DataCache.instance.getOrFetch(
        key: cacheKey,
        fetch: () => ApiClient.instance.proposalsList(params),
        ttl: const Duration(minutes: 5),
      );

      if (mounted) {
        setState(() {
          _proposals = ((cached?['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _total = (cached?['total'] as num?)?.toInt() ?? 0;
          _selected.clear();
          _loading = false;
        });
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
      label: 'proposals',
    );
    if (!ok) return;
    await _runBulk(ApiClient.instance.proposalDelete);
  }

  Future<void> _exportCsv() async {
    try {
      Toast.info(context, 'Exporting...');
      final all = <Map<String, dynamic>>[];
      for (var p = 1; p <= 100; p++) {
        final res = await ApiClient.instance.proposalsList({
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
        filename: CsvExport.datedName('proposals'),
        rows: [
          ['Number', 'Title', 'Lead', 'Total', 'Status', 'Created'],
          ...all.map(
            (p) => [
              '${p['proposal_number'] ?? ''}',
              '${p['title'] ?? ''}',
              p['lead'] is Map ? '${p['lead']['name'] ?? ''}' : '',
              totalOf(p).toStringAsFixed(2),
              '${p['status'] ?? ''}',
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
              : ScreenTitle('Proposals', count: _loading ? null : _total),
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
                      if (_selected.length == _proposals.length) {
                        _selected.clear();
                      } else {
                        _selected
                          ..clear()
                          ..addAll(_proposals.map(_id));
                      }
                    }),
                    child: Text(
                      _selected.length == _proposals.length &&
                              _proposals.isNotEmpty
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
                hint: 'Search proposals',
                onChanged: _onSearchChanged,
                onClear: _clearSearch,
              ),
            ),
            FilterBar(
              title: 'Filter proposals',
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
                    MapEntry('title', 'Title A–Z'),
                    MapEntry('amount', 'Amount'),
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
                    _runBulk((id) => ApiClient.instance.proposalStatus(id, s)),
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
            : AppFab(onPressed: _openForm, label: 'New proposal'),
      ),
    );
  }

  /// Open value + waiting-on-client, from the rows on screen. Shown only
  /// when every row fits on one page, so the sums are never partial.
  Widget? _summary() {
    if (_total > _pageSize || _hasFilters || _proposals.isEmpty) return null;
    var open = 0.0;
    var waiting = 0;
    String? currency;
    for (final p in _proposals) {
      final st = p['status'];
      if (st == 'sent' || st == 'viewed') waiting++;
      if (st == 'draft' || st == 'sent' || st == 'viewed') {
        open += totalOf(p);
        currency ??= p['currency'] as String?;
      }
    }
    Widget cell(String label, String value, CrossAxisAlignment align) => Column(
      crossAxisAlignment: align,
      children: [
        Text(
          label,
          style: TextStyle(
            color: AppColors.textMuted,
            fontSize: 12.5,
            fontWeight: FontWeight.w600,
            fontFamily: 'Satoshi',
          ),
        ),
        const SizedBox(height: 2),
        RollingNumber(
          value,
          style: TextStyle(
            color: AppColors.text,
            fontSize: 20,
            fontWeight: FontWeight.w600,
            fontFamily: 'Clash Display',
          ),
        ),
      ],
    );
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.lgAll,
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          cell(
            'Open value',
            Fmt.money(open, currency: currency),
            CrossAxisAlignment.start,
          ),
          cell('Waiting on client', '$waiting', CrossAxisAlignment.end),
        ],
      ),
    );
  }

  Widget _buildList() {
    if (_loading) return const SkeletonList();
    if (_error != null) return ErrorStateView(error: _error, onRetry: _load);
    if (_proposals.isEmpty) {
      return _hasFilters
          ? EmptyState(
              title: 'No proposals match',
              message: 'Nothing matches these filters or this search.',
              icon: LucideIcons.funnel_x,
              action: 'Clear filters',
              onAction: _clearFilters,
            )
          : EmptyState(
              title: 'No proposals yet',
              message: 'Write one for a lead, then send it from here.',
              icon: LucideIcons.file_text,
              action: 'New proposal',
              onAction: _openForm,
            );
    }
    final summary = _selecting ? null : _summary();

    return RefreshIndicator(
      onRefresh: _load,
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (summary != null)
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              sliver: SliverToBoxAdapter(child: summary),
            ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
            sliver: SliverListGroup(
              itemCount: _proposals.length,
              itemBuilder: (context, i) {
                final proposal = _proposals[i];
                final id = _id(proposal);
                final isSelected = _selected.contains(id);
                return EntranceFade(
                  index: i,
                  child: _ProposalRow(
                    proposal: proposal,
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
                        _openDetail(proposal);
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

  Future<void> _openDetail(Map<String, dynamic> proposal) async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ProposalDetailScreen(proposal: proposal),
      ),
    );
    if (!mounted) return;
    _load();
  }

  Future<void> _openForm({Map<String, dynamic>? proposal}) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => ProposalFormScreen(proposal: proposal)),
    );
    if (!mounted) return;
    if (changed == true) _load();
  }
}

double totalOf(Map<String, dynamic> proposal) {
  final pricing = parseJsonList(proposal['pricing']);
  if (pricing.isEmpty) return 0;
  return pricing.fold<double>(0, (sum, item) {
    final qty = (item['quantity'] as num?)?.toDouble() ?? 1;
    final rate = (item['rate'] as num?)?.toDouble() ?? 0;
    return sum + qty * rate;
  });
}

class _ProposalRow extends StatelessWidget {
  const _ProposalRow({
    required this.proposal,
    required this.onTap,
    required this.onLongPress,
    this.selected = false,
    this.selecting = false,
  });

  final Map<String, dynamic> proposal;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final bool selected;
  final bool selecting;

  @override
  Widget build(BuildContext context) {
    final lead = proposal['lead'];
    final leadName = lead is Map ? '${lead['name'] ?? ''}'.trim() : '';
    final title = '${proposal['title'] ?? 'Untitled'}';
    final status = Status.get(Status.proposals, proposal['status']);
    final sub = [
      if (leadName.isNotEmpty) leadName,
      Fmt.timeAgo(proposal['created_at'] as String?),
    ].where((e) => e.isNotEmpty).join(' · ');

    return ListRow(
      semanticLabel: 'Proposal: $title, ${status.label}',
      selected: selected,
      onTap: onTap,
      onLongPress: onLongPress,
      leading: selecting
          ? CheckMark(checked: selected)
          : leadName.isNotEmpty
          ? Avatar(leadName)
          : const IconTile(LucideIcons.file_text),
      title: title,
      subtitle: sub,
      trailing: RowEnd(
        top: Text(
          Fmt.money(
            totalOf(proposal),
            currency: proposal['currency'] as String?,
          ),
          style: TextStyle(
            color: AppColors.text,
            fontSize: 15,
            fontWeight: FontWeight.w600,
            fontFamily: 'Clash Display',
          ),
        ),
        bottom: StatusBadge(meta: status),
      ),
    );
  }
}
