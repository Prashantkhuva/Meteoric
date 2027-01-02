import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/shared/widgets/rolling_number.dart';

Widget _host(String text, {Object? spin}) => MaterialApp(
  home: Scaffold(
    body: Center(
      child: RollingNumber(
        text,
        spin: spin,
        style: const TextStyle(fontSize: 20),
      ),
    ),
  ),
);

void main() {
  test('spring and soft curves start at 0 and end at 1', () {
    for (final c in [AppMotion.spring, AppMotion.soft]) {
      expect(c.transform(0), 0);
      expect(c.transform(1), 1);
    }
    // Spring overshoots a little, soft never does.
    final peak = [
      for (var i = 1; i < 100; i++) AppMotion.spring.transform(i / 100),
    ].reduce((a, b) => a > b ? a : b);
    expect(peak, greaterThan(1.05));
    expect(peak, lessThan(1.2));
    for (var i = 1; i < 100; i++) {
      expect(AppMotion.soft.transform(i / 100), lessThanOrEqualTo(1));
    }
  });

  testWidgets('rolls to new value and settles', (tester) async {
    await tester.pumpWidget(_host('₹2,72,500'));
    expect(find.bySemanticsLabel('₹2,72,500'), findsOneWidget);

    await tester.pumpWidget(_host('₹3,10,000'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('₹3,10,000'), findsOneWidget);

    // Shorter string must not throw (columns keyed from the right).
    await tester.pumpWidget(_host('₹900'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('a new spin turns the digits even when the amount is the same', (
    tester,
  ) async {
    await tester.pumpWidget(_host('₹0', spin: 'January'));
    await tester.pumpAndSettle();
    expect(tester.hasRunningAnimations, isFalse);

    await tester.pumpWidget(_host('₹0', spin: '2027'));
    await tester.pump(const Duration(milliseconds: 100));
    expect(tester.hasRunningAnimations, isTrue);
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('₹0'), findsOneWidget);
  });
}
