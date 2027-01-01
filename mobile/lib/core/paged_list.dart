import 'dart:async';

import 'package:flutter/widgets.dart';

import 'data_cache.dart';

typedef Json = Map<String, dynamic>;

/// State of one server list: rows, search, filters, more rows on scroll,
/// selection and bulk actions.
///
/// - Shows the cached copy at once and refreshes behind it.
/// - Drops a slow, older response when a newer request has started.
/// - Reloads itself when [DataCache] reports a write that touched it.
class PagedList extends ChangeNotifier {
  PagedList({
    required this.cacheKey,
    required this.fetch,
    Map<String, String> filters = const {'status': 'all', 'sort': 'newest'},
    this.params = const {},
    this.pageSize = 15,
    this.onRows,
  }) : defaults = filters,
       filters = {...filters} {
    _changes = DataCache.instance.changes.listen((prefix) {
      if (cacheKey.startsWith(prefix)) _reloadSoon();
    });
  }

  /// Cache prefix, e.g. `invoices_`.
  final String cacheKey;
  final Future<Json> Function(Json params) fetch;
  final Map<String, String> defaults;

  /// Extra request parameters, sent every time.
  final Json params;
  final int pageSize;

  /// Called after rows arrive, for extra data that depends on them.
  final void Function(List<Json> rows)? onRows;

  final search = TextEditingController();
  Map<String, String> filters;

  List<Json> rows = const [];
  int total = 0;

  /// The last first-page response, for extra fields such as status counts.
  Json raw = const {};
  Object? error;
  bool loading = true;
  bool loadingMore = false;
  bool moreFailed = false;

  final Set<int> selected = {};
  bool selectMode = false;
  bool busy = false;

  late final StreamSubscription<String> _changes;
  Timer? _debounce;
  Timer? _reload;
  int _request = 0;
  bool _disposed = false;

  static int idOf(Json row) => (row['id'] as num).toInt();

  bool get selecting => selectMode || selected.isNotEmpty;
  bool get hasMore => rows.length < total;
  bool get allSelected => rows.isNotEmpty && selected.length == rows.length;
  bool get filtered =>
      search.text.trim().isNotEmpty ||
      filters.entries.any((e) => e.key != 'sort' && e.value != defaults[e.key]);

  /// A filter other than the status differs from its default.
  bool get sheetActive => filters.entries.any(
    (e) => e.key != 'status' && e.value != defaults[e.key],
  );

  Json _query(int page, int size) => {
    'page': page,
    'pageSize': size,
    'search': search.text.trim(),
    ...filters,
    ...params,
  };

  String get _key =>
      '$cacheKey${filters.values.join('_')}_${search.text.trim()}';

  static List<Json> _rowsOf(Json? res) => [
    for (final r in (res?['data'] as List?) ?? const [])
      (r as Map).cast<String, dynamic>(),
  ];

  void _apply(Json res) {
    raw = res;
    rows = _rowsOf(res);
    total = (res['total'] as num?)?.toInt() ?? rows.length;
    selected.retainAll(rows.map(idOf));
    error = null;
    loading = false;
    moreFailed = false;
    onRows?.call(rows);
  }

  /// First page for the current search and filters. [silent] keeps what is on
  /// screen until fresh rows arrive, and keeps as many rows as were loaded.
  Future<void> load({bool silent = false}) async {
    final request = ++_request;
    final key = _key;
    loadingMore = false;
    if (!silent) {
      final cached = DataCache.instance.peek(key);
      if (cached != null) {
        _apply(cached);
      } else {
        loading = true;
        error = null;
      }
      _notify();
    }
    final size = loading ? pageSize : rows.length.clamp(pageSize, 100);
    try {
      final res = await DataCache.instance.fetchFresh(
        key: key,
        fetch: () => fetch(_query(1, size)),
      );
      if (request != _request || _disposed) return;
      _apply(res);
    } catch (err) {
      if (request != _request || _disposed) return;
      // With rows on screen a failed refresh is not worth losing them.
      if (rows.isEmpty || loading) error = err;
      loading = false;
    }
    _notify();
  }

  Future<void> refresh() => load(silent: true);

  /// Next rows, added to the end. Call it when the end scrolls near.
  Future<void> loadMore() async {
    if (loading || loadingMore || !hasMore) return;
    final request = _request;
    loadingMore = true;
    moreFailed = false;
    _notify();
    try {
      final res = await fetch(_query(rows.length ~/ pageSize + 1, pageSize));
      if (request != _request || _disposed) return;
      final have = {for (final r in rows) idOf(r)};
      final fresh = _rowsOf(res).where((r) => !have.contains(idOf(r)));
      // Nothing new means the list shrank on the server: stop asking.
      total = fresh.isEmpty
          ? rows.length
          : (res['total'] as num?)?.toInt() ?? total;
      rows = [...rows, ...fresh];
      onRows?.call(rows);
    } catch (_) {
      if (request != _request || _disposed) return;
      moreFailed = true;
    }
    loadingMore = false;
    _notify();
  }

  void _reloadSoon() {
    // A bulk action reports one write per row; one reload covers them all.
    _reload?.cancel();
    _reload = Timer(const Duration(milliseconds: 120), () {
      if (!busy) load(silent: true);
    });
  }

  void onSearchChanged(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), load);
  }

  void clearSearch() {
    _debounce?.cancel();
    search.clear();
    load();
  }

  void setFilters(Map<String, String> next) {
    filters = {...defaults, ...next};
    exitSelect();
    load();
  }

  void clearFilters() {
    _debounce?.cancel();
    search.clear();
    setFilters({'sort': ?filters['sort']});
  }

  void startSelect() {
    selectMode = true;
    _notify();
  }

  void exitSelect() {
    selectMode = false;
    selected.clear();
    _notify();
  }

  void toggle(int id) {
    if (!selected.remove(id)) selected.add(id);
    _notify();
  }

  void toggleAll() {
    if (allSelected) {
      selected.clear();
    } else {
      selected.addAll(rows.map(idOf));
    }
    _notify();
  }

  /// Runs [action] on every selected row. Returns how many failed.
  Future<int> runBulk(Future<Object?> Function(int id) action) async {
    if (busy) return 0;
    busy = true;
    _notify();
    final done = await Future.wait(
      selected.map(
        (id) => action(id).then((_) => true).catchError((_) => false),
      ),
    );
    if (!_disposed) {
      busy = false;
      exitSelect();
      await load(silent: true);
    }
    return done.where((ok) => !ok).length;
  }

  /// Every row for the current search and filters, for exports.
  Future<List<Json>> fetchAll() async {
    final all = <Json>[];
    for (var page = 1; page <= 100; page++) {
      final res = await fetch(_query(page, 100));
      final batch = _rowsOf(res);
      all.addAll(batch);
      if (batch.isEmpty || all.length >= ((res['total'] as num?) ?? 0)) break;
    }
    return all;
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _changes.cancel();
    _debounce?.cancel();
    _reload?.cancel();
    search.dispose();
    super.dispose();
  }
}
