import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/nav_order.dart';

void main() {
  test('most-opened tab moves first, ties keep default order', () {
    expect(NavOrder.byUsage([0, 1, 2, 3], {2: 5, 3: 1}), [2, 3, 0, 1]);
  });

  test('no usage keeps default order', () {
    expect(NavOrder.byUsage([0, 1, 2, 3], {}), [0, 1, 2, 3]);
  });

  test('Home stays first however often other tabs are opened', () {
    expect(NavOrder.homeFirst({3: 9, 2: 4, 0: 1}), [0, 3, 2, 1]);
    expect(NavOrder.homeFirst({}), [0, 1, 2, 3]);
  });

  test('decode skips malformed entries', () {
    expect(NavOrder.decode(['1:4', 'x:2', '3', '2:notanumber', '0:7']), {
      1: 4,
      0: 7,
    });
    expect(NavOrder.decode(null), isEmpty);
  });
}
