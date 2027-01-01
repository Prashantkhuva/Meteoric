import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../features/home/home_tab.dart';
import 'bulk_actions_bar.dart';
import 'common.dart';
import 'csv_export.dart';
import 'error_views.dart';
import 'filter_bar.dart';
import 'hub.dart';
import 'list_kit.dart';
import 'rolling_number.dart';
import 'skeleton.dart';

/// What a row needs to draw itself and react.
class RowState {
  const RowState({
    required this.selected,
    required this.selecting,
    required this.onTap,
    required this.onLongPress,
  });

  final bool selected;
  final bool selecting;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;
}

typedef RowBuilder = Widget Function(Json row, RowState state);

/// Spreadsheet export of every row that matches the current filters.
class CsvSpec {
  const CsvSpec(this.name, this.columns);

  final String name;
  final Map<String, Object? Function(Json row)> columns;
}

/// Every record list in the app: title, search, filters, rows that load more
/// as you scroll, pull to refresh, selection with bulk actions, and the
/// loading, empty and error states. The state lives in [list].
class ListPage extends StatefulWidget {
  const ListPage({
    super.key,
    required this.list,
    required this.title,
    required this.noun,
    required this.filters,
    required this.row,
    required this.onOpen,
    required this.emptyTitle,
    required this.emptyMessage,
    required this.emptyIcon,
    this.searchHint,
    this.counts,
    this.body,
    this.onAdd,
    this.addLabel,
    this.emptySecondary,
    this.onEmptySecondary,
    this.onDelete,
    this.onStatus,
    this.statusOptions,
    this.csv,
    this.menu = const [],
    this.actions = const [],
    this.skeleton,
  });

  final PagedList list;
  final String title;

  /// Plural, lower case: "invoices".
  final String noun;
  final String? searchHint;

  /// The first group shows as chips, all of them in the filter sheet.
  final List<FilterGroup> filters;

  /// Rows per value of the first group.
  final Map<String, int>? Function()? counts;
  final RowBuilder row;

  /// Draws the rows when they are not a plain list.
  final List<Widget> Function(List<Json> rows, Widget Function(Json) row)? body;

  final void Function(Json row) onOpen;
  final VoidCallback? onAdd;
  final String? addLabel;
  final String emptyTitle;
  final String emptyMessage;
  final IconData emptyIcon;
  final String? emptySecondary;
  final VoidCallback? onEmptySecondary;

  /// Turn on selection: what each bulk action does to one row.
  final Future<Object?> Function(int id)? onDelete;
  final Future<Object?> Function(int id, String status)? onStatus;

  /// Statuses a bulk action can set; the first filter's options when null.
  final List<MapEntry<String, String>>? statusOptions;
  final CsvSpec? csv;
  final List<MenuAction> menu;

  /// Extra round buttons beside search.
  final List<Widget> actions;
  final Widget? skeleton;

  @override
  State<ListPage> createState() => _ListPageState();
}

class _ListPageState extends State<ListPage> {
  final _scroll = ScrollController();
  final _searchFocus = FocusNode();
  bool _searching = false;

  PagedList get _list => widget.list;
  bool get _canSelect => widget.onDelete != null || widget.onStatus != null;

  @override
  void initState() {
    super.initState();
    _searching = _list.search.text.isNotEmpty;
    // Load first: it notifies at once, and this frame is still being built.
    _list.load();
    _list.addListener(_onList);
  }

  void _onList() {
    if (!mounted) return;
    if (HubScope.of(context) != null) navHidden.value = _list.selecting;
    setState(() {});
  }

  @override
  void dispose() {
    _list.removeListener(_onList);
    _scroll.dispose();
    _searchFocus.dispose();
    super.dispose();
  }

  bool _onScroll(ScrollNotification n) {
    if (n.metrics.axis == Axis.vertical && n.metrics.extentAfter < 600) {
      _list.loadMore();
    }
    return false;
  }

  void _toggleSearch() {
    setState(() => _searching = !_searching);
    if (_searching) {
      _searchFocus.requestFocus();
    } else {
      _searchFocus.unfocus();
      if (_list.search.text.isNotEmpty) _list.clearSearch();
    }
  }

  FilterBar _filterBar() => FilterBar(
    title: 'Filter ${widget.noun}',
    groups: widget.filters,
    values: _list.filters,
    counts: widget.counts?.call(),
    sheetChip: false,
    onChanged: _list.setFilters,
  );

  Future<void> _bulk(
    Future<Object?> Function(int id) action,
    String done,
  ) async {
    final total = _list.selected.length;
    final failed = await _list.runBulk(action);
    if (!mounted) return;
    failed == 0
        ? Toast.success(context, done)
        : Toast.error(context, '$failed of $total could not be changed');
  }

  Future<void> _delete() async {
    final ok = await confirmBulkDelete(
      context,
      count: _list.selected.length,
      label: widget.noun,
    );
    if (ok) await _bulk(widget.onDelete!, 'Deleted');
  }

  Future<void> _export() async {
    final csv = widget.csv!;
    try {
      Toast.info(context, 'Preparing the file');
      final rows = await _list.fetchAll();
      await CsvExport.share(
        filename: CsvExport.datedName(csv.name),
        rows: [
          csv.columns.keys.toList(),
          for (final r in rows)
            [for (final cell in csv.columns.values) '${cell(r) ?? ''}'],
        ],
      );
    } catch (err) {
      if (mounted) Toast.error(context, '$err');
    }
  }

  Widget _row(Json row) {
    final id = PagedList.idOf(row);
    return KeyedSubtree(
      key: ValueKey(id),
      child: widget.row(
        row,
        RowState(
          selected: _list.selected.contains(id),
          selecting: _list.selecting,
          onTap: () {
            if (_list.selecting) {
              Haptic.tap();
              _list.toggle(id);
            } else {
              widget.onOpen(row);
            }
          },
          onLongPress: _canSelect
              ? () {
                  Haptic.medium();
                  _list.toggle(id);
                }
              : null,
        ),
      ),
    );
  }

  List<Widget> _content() {
    if (_list.loading) {
      return [
        SliverToBoxAdapter(child: widget.skeleton ?? const SkeletonRows()),
      ];
    }
    if (_list.error != null) {
      return [
        SliverFillRemaining(
          child: ErrorStateView(error: _list.error, onRetry: _list.load),
        ),
      ];
    }
    if (_list.rows.isEmpty) {
      return [
        SliverFillRemaining(
          child: _list.filtered
              ? EmptyState(
                  title: 'No ${widget.noun} match',
                  message: 'Nothing matches these filters or this search.',
                  icon: LucideIcons.funnel_x,
                  action: 'Clear filters',
                  onAction: () {
                    setState(() => _searching = false);
                    _list.clearFilters();
                  },
                )
              : EmptyState(
                  title: widget.emptyTitle,
                  message: widget.emptyMessage,
                  icon: widget.emptyIcon,
                  action: widget.addLabel,
                  onAction: widget.onAdd,
                  secondaryAction: widget.emptySecondary,
                  onSecondary: widget.onEmptySecondary,
                ),
        ),
      ];
    }
    return widget.body?.call(_list.rows, _row) ??
        [
          SliverListGroup(
            itemCount: _list.rows.length,
            itemBuilder: (_, i) =>
                EntranceFade(index: i, child: _row(_list.rows[i])),
          ),
        ];
  }

  Widget _footer() {
    if (_list.loading || _list.rows.isEmpty) return const SizedBox.shrink();
    if (_list.moreFailed) {
      return Center(
        child: TextButton(
          onPressed: _list.loadMore,
          child: const Text('Could not load more. Try again'),
        ),
      );
    }
    return _list.hasMore
        ? const Padding(
            padding: EdgeInsets.all(24),
            child: Center(child: AppSpinner(size: 22)),
          )
        : const SizedBox.shrink();
  }

  @override
  Widget build(BuildContext context) {
    final inHub = HubScope.of(context) != null;
    final bar = _filterBar();
    final menu = [
      if (!inHub && widget.onAdd != null)
        MenuAction(widget.addLabel!, LucideIcons.plus, widget.onAdd!),
      if (_canSelect)
        MenuAction('Select', LucideIcons.list_checks, _list.startSelect),
      if (widget.csv != null)
        MenuAction('Export CSV', LucideIcons.file_down, _export),
      ...widget.menu,
    ];
    return PopScope(
      // Back first leaves selection or search, then the screen.
      canPop: !_list.selecting && !_searching,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        _list.selecting ? _list.exitSelect() : _toggleSearch();
      },
      child: UnfocusOnTap(
        child: Scaffold(
          body: SafeArea(
            bottom: false,
            child: RefreshIndicator(
              onRefresh: () async {
                await _list.refresh();
                Haptic.success();
              },
              child: NotificationListener<ScrollNotification>(
                onNotification: _onScroll,
                child: CustomScrollView(
                  controller: _scroll,
                  physics: const AlwaysScrollableScrollPhysics(),
                  slivers: [
                    SliverToBoxAdapter(
                      child: PageHead(
                        title: widget.title,
                        actions: [
                          if (widget.searchHint != null)
                            CircleButton(
                              icon: _searching
                                  ? LucideIcons.x
                                  : LucideIcons.search,
                              tooltip: _searching ? 'Close search' : 'Search',
                              onPressed: _toggleSearch,
                            ),
                          if (widget.filters.length > 1)
                            CircleButton(
                              icon: LucideIcons.sliders_horizontal,
                              tooltip: 'Filter and sort',
                              dot: _list.sheetActive,
                              onPressed: () => bar.openSheet(context),
                            ),
                          ...widget.actions,
                          if (menu.isNotEmpty)
                            MoreMenu(actions: menu, filled: true),
                        ],
                      ),
                    ),
                    SliverToBoxAdapter(
                      child: AnimatedSize(
                        duration: AppMotion.reduce(context)
                            ? Duration.zero
                            : AppMotion.pop,
                        curve: AppMotion.out,
                        alignment: Alignment.topCenter,
                        child: _searching
                            ? Padding(
                                padding: const EdgeInsets.fromLTRB(
                                  20,
                                  16,
                                  20,
                                  0,
                                ),
                                child: SearchField(
                                  controller: _list.search,
                                  focusNode: _searchFocus,
                                  hint: widget.searchHint!,
                                  onChanged: _list.onSearchChanged,
                                  onClear: _list.clearSearch,
                                ),
                              )
                            : const SizedBox(width: double.infinity),
                      ),
                    ),
                    if (widget.filters.isNotEmpty)
                      HubReveal(
                        sliver: SliverPadding(
                          padding: const EdgeInsets.only(top: 16),
                          sliver: SliverToBoxAdapter(child: bar),
                        ),
                      )
                    else
                      const SliverToBoxAdapter(child: SizedBox(height: 12)),
                    for (final sliver in _content())
                      HubReveal(
                        sliver: SliverPadding(
                          padding: const EdgeInsets.symmetric(horizontal: 20),
                          sliver: sliver,
                        ),
                      ),
                    SliverToBoxAdapter(child: _footer()),
                    SliverPadding(
                      padding: EdgeInsets.only(
                        bottom:
                            (inHub || _list.selecting ? navSpace : 32) +
                            MediaQuery.paddingOf(context).bottom,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          extendBody: true,
          bottomNavigationBar: _list.selecting
              ? BulkActionBar(
                  count: _list.selected.length,
                  busy: _list.busy,
                  onClear: _list.exitSelect,
                  allSelected: _list.allSelected,
                  onToggleAll: _list.toggleAll,
                  onDelete: widget.onDelete == null ? null : _delete,
                  statusOptions: widget.onStatus == null
                      ? null
                      : widget.statusOptions ?? widget.filters.first.options,
                  onStatus: widget.onStatus == null
                      ? null
                      : (s) => _bulk((id) => widget.onStatus!(id, s), 'Moved'),
                )
              : null,
        ),
      ),
    );
  }
}

/// Row without a picture: title and amount, a line under it, a note with a
/// status, and an optional step meter.
class RecordRow extends StatelessWidget {
  const RecordRow({
    super.key,
    required this.state,
    required this.title,
    this.leading,
    this.end,
    this.subtitle = '',
    this.note = '',
    this.noteColor,
    this.tail,
    this.meter,
    this.semanticLabel,
  });

  final RowState state;
  final String title;
  final Widget? leading;
  final String? end;
  final String subtitle;
  final String note;
  final Color? noteColor;
  final Widget? tail;
  final Widget? meter;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    const small = TextStyle(fontSize: 13.5, height: 1.35);
    final lead = state.selecting ? CheckMark(checked: state.selected) : leading;
    return Semantics(
      button: true,
      selected: state.selected,
      label: semanticLabel,
      child: Pressable(
        scale: 0.985,
        onPressed: state.onTap,
        onLongPress: state.onLongPress,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 15),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AnimatedSize(
                duration: AppMotion.slow,
                curve: AppMotion.out,
                child: lead == null
                    ? const SizedBox.shrink()
                    : Padding(
                        padding: const EdgeInsets.only(right: 14),
                        child: lead,
                      ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppColors.text,
                              fontSize: 16,
                              fontWeight: FontWeight.w500,
                              letterSpacing: -0.16,
                            ),
                          ),
                        ),
                        if (end != null) ...[
                          const SizedBox(width: 12),
                          Text(
                            end!,
                            style: AppText.tabular(
                              TextStyle(
                                color: AppColors.text,
                                fontSize: 15,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (subtitle.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 1),
                        child: Text(
                          subtitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: small.copyWith(color: AppColors.textMuted),
                        ),
                      ),
                    if (note.isNotEmpty || tail != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                note,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: small.copyWith(
                                  color: noteColor ?? AppColors.textFaint,
                                ),
                              ),
                            ),
                            if (tail != null) ...[
                              const SizedBox(width: 10),
                              tail!,
                            ],
                          ],
                        ),
                      ),
                    if (meter != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 9),
                        child: meter,
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "To collect" over a large number, above a money list.
class MoneyHead extends StatelessWidget {
  const MoneyHead({super.key, required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 6, bottom: 8),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(color: AppColors.textMuted, fontSize: 14)),
        const SizedBox(height: 4),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: RollingNumber(
            value,
            style: AppText.display(
              TextStyle(color: AppColors.text, fontSize: 50, height: 1.05),
            ),
          ),
        ),
      ],
    ),
  );
}
