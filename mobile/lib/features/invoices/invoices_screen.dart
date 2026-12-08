import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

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
import 'invoice_detail_screen.dart';
import 'invoice_form_screen.dart';

class InvoicesScreen extends StatefulWidget {
  const InvoicesScreen({super.key});

  @override
  State<InvoicesScreen> createState() => _InvoicesScreenState();
}

class _InvoicesScreenState extends State<InvoicesScreen> {
  static const _pageSize = 15;

  static const _statusOptions = [
    MapEntry('draft', 'Draft'),
    MapEntry('sent', 'Sent'),
    MapEntry('paid', 'Paid'),
    MapEntry('overdue', 'Overdue'),
    MapEntry('cancelled', 'Cancelled'),
  ];

  final _search = TextEditingController();
  Timer? _debounce;

  List<Map<String, dynamic>> _invoices = [];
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

  void _setStatus(String status) {
    setState(() => _status = status);
    _page = 1;
    _load();
  }

  void _clearFilters() {
    _search.clear();
    _setStatus('all');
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
      DataCache.instance.invalidatePrefix('invoices_');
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
          'invoices_${_page}_${_status}_${_sort}_${_search.text.trim()}';

      final (cached, isStale) = await DataCache.instance.getOrFetch(
        key: cacheKey,
        fetch: () => ApiClient.instance.invoicesList(params),
        ttl: const Duration(minutes: 5),
      );

      if (mounted) {
        setState(() {
          _invoices = ((cached?['data'] as List?) ?? const [])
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
      label: 'invoices',
    );
    if (!ok) return;
    await _runBulk(ApiClient.instance.invoiceDelete);
  }

  double totalOf(Map<String, dynamic> invoice) => invoiceTotal(invoice);

  Future<void> _exportCsv() async {
    try {
      Toast.info(context, 'Exporting...');
      final all = <Map<String, dynamic>>[];
      for (var p = 1; p <= 100; p++) {
        final res = await ApiClient.instance.invoicesList({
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
        filename: CsvExport.datedName('invoices'),
        rows: [
          ['Number', 'Client', 'Total', 'Currency', 'Status', 'Due', 'Created'],
          ...all.map(
            (inv) => [
              '${inv['invoice_number'] ?? ''}',
              inv['client'] is Map ? '${inv['client']['name'] ?? ''}' : '',
              totalOf(inv).toStringAsFixed(2),
              '${inv['currency'] ?? ''}',
              '${inv['status'] ?? ''}',
              csvDate(inv['due_date']),
              csvDate(inv['created_at']),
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
              : ScreenTitle('Invoices', count: _loading ? null : _total),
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
                      if (_selected.length == _invoices.length) {
                        _selected.clear();
                      } else {
                        _selected
                          ..clear()
                          ..addAll(_invoices.map(_id));
                      }
                    }),
                    child: Text(
                      _selected.length == _invoices.length &&
                              _invoices.isNotEmpty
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
                hint: 'Search invoices',
                onChanged: _onSearchChanged,
                onClear: _clearSearch,
              ),
            ),
            FilterBar(
              title: 'Filter invoices',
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
                    MapEntry('number', 'Number'),
                    MapEntry('amount', 'Amount'),
                    MapEntry('deadline', 'Due date'),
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
                    _runBulk((id) => ApiClient.instance.invoiceStatus(id, s)),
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
            : AppFab(onPressed: _openForm, label: 'New invoice'),
      ),
    );
  }

  /// Outstanding / Overdue / Paid this month from the rows on screen.
  /// Shown only when every invoice is on this page, unfiltered, in one
  /// currency, so a sum is never partial or mixed.
  Widget? _summary() {
    if (_total > _pageSize || _hasFilters || _invoices.isEmpty) return null;
    final currencies = _invoices.map((i) => i['currency'] ?? 'INR').toSet();
    if (currencies.length != 1) return null;
    final currency = currencies.first as String?;
    final now = DateTime.now();
    var outstanding = 0.0, overdue = 0.0, paid = 0.0;
    for (final inv in _invoices) {
      final t = totalOf(inv);
      switch (inv['status']) {
        case 'sent':
          outstanding += t;
        case 'overdue':
          outstanding += t;
          overdue += t;
        case 'paid':
          final at = DateTime.tryParse(
            '${inv['paid_at'] ?? inv['updated_at'] ?? ''}',
          );
          if (at != null && at.year == now.year && at.month == now.month) {
            paid += t;
          }
      }
    }
    String short(double v) => Fmt.compactMoney(v, currency: currency);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          InvoiceKpi(
            'Outstanding',
            short(outstanding),
            onTap: () => _setStatus('sent'),
          ),
          const SizedBox(width: 8),
          InvoiceKpi(
            'Overdue',
            short(overdue),
            danger: overdue > 0,
            onTap: () => _setStatus('overdue'),
          ),
          const SizedBox(width: 8),
          InvoiceKpi(
            'Paid · ${DateFormat('MMM').format(now)}',
            short(paid),
            onTap: () => _setStatus('paid'),
          ),
        ],
      ),
    );
  }

  Widget _buildList() {
    if (_loading) return const SkeletonList();
    if (_error != null) return ErrorStateView(error: _error, onRetry: _load);
    if (_invoices.isEmpty) {
      return _hasFilters
          ? EmptyState(
              title: 'No invoices match',
              message: 'Nothing matches these filters or this search.',
              icon: LucideIcons.funnel_x,
              action: 'Clear filters',
              onAction: _clearFilters,
            )
          : EmptyState(
              title: 'No invoices yet',
              message: 'Invoices are billed to a client. Add a client first, then create the invoice.',
              icon: LucideIcons.receipt,
              action: 'New invoice',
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
              itemCount: _invoices.length,
              itemBuilder: (context, i) {
                final invoice = _invoices[i];
                final id = _id(invoice);
                final isSelected = _selected.contains(id);
                return EntranceFade(
                  index: i,
                  child: InvoiceRow(
                    invoice: invoice,
                    total: totalOf(invoice),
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
                        _openDetail(invoice);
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

  Future<void> _openDetail(Map<String, dynamic> invoice) async {
    await Navigator.of(context)
        .push(AppMotion.page(InvoiceDetailScreen(invoice: invoice)));
    if (!mounted) return;
    _load(silent: true);
  }

  Future<void> _openForm({Map<String, dynamic>? invoice}) async {
    final changed = await Navigator.of(context)
        .push<bool>(AppMotion.page(InvoiceFormScreen(invoice: invoice)));
    if (!mounted) return;
    if (changed == true) _load(silent: true);
  }
}

class InvoiceKpi extends StatelessWidget {
  const InvoiceKpi(
    this.label,
    this.value, {
    super.key,
    this.onTap,
    this.danger = false,
  });

  final String label;
  final String value;
  final VoidCallback? onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final fg = danger ? AppColors.red : AppColors.text;
    return Expanded(
      child: Material(
        color: danger ? AppColors.errorTint : AppColors.card,
        borderRadius: AppRadius.lgAll,
        child: InkWell(
          borderRadius: AppRadius.lgAll,
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
            decoration: BoxDecoration(
              borderRadius: AppRadius.lgAll,
              border: Border.all(
                color: danger ? Colors.transparent : AppColors.border,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: danger ? AppColors.red : AppColors.textMuted,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    fontFamily: 'Satoshi',
                  ),
                ),
                const SizedBox(height: 4),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: RollingNumber(
                    value,
                    style: TextStyle(
                      color: fg,
                      fontSize: 18,
                      fontWeight: FontWeight.w600,
                      fontFamily: 'Clash Display',
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// "6 days late" / "Due 15 Dec" / "Paid 18 Nov" for an invoice row.
(String, bool) invoiceDueLabel(Map<String, dynamic> inv) {
  final status = inv['status'];
  if (status == 'paid') {
    final at = '${inv['paid_at'] ?? ''}';
    return (at.isEmpty ? 'Paid' : 'Paid ${Fmt.shortDate(at)}', false);
  }
  final due = DateTime.tryParse('${inv['due_date'] ?? ''}');
  if (due == null || status == 'cancelled' || status == 'draft') {
    return (status == 'draft' ? 'Draft' : '', false);
  }
  final today = DateUtils.dateOnly(DateTime.now());
  final late = today.difference(DateUtils.dateOnly(due)).inDays;
  if (late > 0) return ('$late ${late == 1 ? 'day' : 'days'} late', true);
  if (late == 0) return ('Due today', false);
  return ('Due ${Fmt.shortDate(inv['due_date'] as String?)}', false);
}

class InvoiceRow extends StatelessWidget {
  const InvoiceRow({
    super.key,
    required this.invoice,
    required this.total,
    required this.onTap,
    required this.onLongPress,
    this.selected = false,
    this.selecting = false,
  });

  final Map<String, dynamic> invoice;
  final double total;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final bool selected;
  final bool selecting;

  @override
  Widget build(BuildContext context) {
    final client = invoice['client'];
    final clientName = client is Map ? '${client['name'] ?? '—'}' : '—';
    final number =
        '${invoice['invoice_number'] ?? 'Invoice #${invoice['id']}'}';
    final status = Status.get(Status.invoices, invoice['status']);
    final (due, late) = invoiceDueLabel(invoice);

    return ListRow(
      semanticLabel: 'Invoice $number, $clientName, ${status.label}',
      selected: selected,
      onTap: onTap,
      onLongPress: onLongPress,
      leading: selecting
          ? CheckMark(checked: selected)
          : IconTile(LucideIcons.receipt, color: late ? AppColors.red : null),
      title: clientName,
      subtitleWidget: Text.rich(
        TextSpan(
          text: number,
          children: [
            if (due.isNotEmpty) const TextSpan(text: ' · '),
            if (due.isNotEmpty)
              TextSpan(
                text: due,
                style: late
                    ? TextStyle(
                        color: AppColors.red,
                        fontWeight: FontWeight.w700,
                      )
                    : null,
              ),
          ],
        ),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          color: AppColors.textMuted,
          fontSize: 12.5,
          fontFamily: 'Satoshi',
        ),
      ),
      trailing: RowEnd(
        top: Text(
          Fmt.money(total, currency: invoice['currency'] as String?),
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

/// Invoice total from its line items plus tax.
double invoiceTotal(Map<String, dynamic> invoice) {
  final rawItems = invoice['items'];
  final tax = (invoice['tax'] as num?)?.toDouble() ?? 0;
  List? items;
  if (rawItems is List) {
    items = rawItems;
  } else if (rawItems is String) {
    try {
      final parsed = jsonDecode(rawItems);
      if (parsed is List) items = parsed;
    } catch (_) {}
  }
  if (items == null || items.isEmpty) return 0;
  final subtotal = items.fold<double>(0, (sum, item) {
    final qty = (item['quantity'] as num?)?.toDouble() ?? 1;
    final rate = (item['rate'] as num?)?.toDouble() ?? 0;
    return sum + qty * rate;
  });
  return subtotal + tax;
}
