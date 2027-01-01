import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/api_client.dart';
import 'package:meteoric_admin/core/data_cache.dart';
import 'package:meteoric_admin/core/paged_list.dart';
import 'package:shared_preferences/shared_preferences.dart';

Json page(Iterable<int> ids, int total) => {
  'data': [
    for (final i in ids) {'id': i},
  ],
  'total': total,
};

List<int> ids(PagedList l) => l.rows.map(PagedList.idOf).toList();

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await DataCache.instance.init();
    DataCache.instance.clear();
  });

  test('a slow older response never replaces a newer one', () async {
    final slow = Completer<Json>();
    final list = PagedList(
      cacheKey: 'leads_',
      fetch: (p) async =>
          p['status'] == 'all' ? await slow.future : page([2], 1),
    );
    final first = list.load();
    list.setFilters({'status': 'lost'});
    await Future<void>.delayed(Duration.zero);
    slow.complete(page([1], 1));
    await first;
    expect(ids(list), [2]);
    list.dispose();
  });

  test('loads more, without repeats, until the end', () async {
    final list = PagedList(
      cacheKey: 'leads_',
      pageSize: 2,
      fetch: (p) async => p['page'] == 1 ? page([5, 4], 3) : page([4, 3], 3),
    );
    await list.load();
    expect(list.hasMore, isTrue);
    await list.loadMore();
    expect(ids(list), [5, 4, 3]);
    expect(list.hasMore, isFalse);
    list.dispose();
  });

  test('a write reloads the list once and keeps the loaded rows', () async {
    final sizes = <Object?>[];
    final list = PagedList(
      cacheKey: 'invoices_',
      pageSize: 2,
      fetch: (p) async {
        sizes.add(p['pageSize']);
        return page([for (var i = 0; i < (p['pageSize'] as int); i++) i], 9);
      },
    );
    await list.load();
    await list.loadMore();
    sizes.clear();
    DataCache.instance.markStale(['leads_', 'invoices_']);
    DataCache.instance.markStale(['invoices_']);
    await Future<void>.delayed(const Duration(milliseconds: 200));
    expect(sizes, hasLength(1));
    list.dispose();
  });

  test('a failed refresh keeps the rows; a failed first load errors', () async {
    var ok = true;
    final list = PagedList(
      cacheKey: 'x_',
      fetch: (_) async => ok ? page([1], 1) : throw Exception('offline'),
    );
    await list.load();
    ok = false;
    await list.refresh();
    expect(ids(list), [1]);
    expect(list.error, isNull);
    list.setFilters({'status': 'paid'});
    await Future<void>.delayed(Duration.zero);
    expect(list.error, isNotNull);
    list.dispose();
  });

  test('bulk action reports failures and clears the selection', () async {
    final list = PagedList(cacheKey: 'x_', fetch: (_) async => page([1, 2], 2));
    await list.load();
    list.toggleAll();
    final failed = await list.runBulk(
      (id) async => id == 2 ? throw Exception('no') : null,
    );
    expect(failed, 1);
    expect(list.selecting, isFalse);
    expect(list.busy, isFalse);
    list.dispose();
  });

  test('only writes make cached lists stale', () {
    expect(ApiClient.staleAfter('/api/admin/leads', 'list'), isEmpty);
    expect(
      ApiClient.staleAfter('/api/admin/invoices', 'payment'),
      containsAll(['invoices_', 'projects_', 'overview']),
    );
    expect(ApiClient.staleAfter('/api/admin/email', 'send'), ['email_sent_']);
  });
}
