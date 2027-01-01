import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/shared/widgets/app_intro.dart';

void main() {
  Widget app(VoidCallback onTap, {bool reduce = false}) => MaterialApp(
    builder: (context, child) => MediaQuery(
      data: MediaQuery.of(context).copyWith(disableAnimations: reduce),
      child: AppIntro(child: child!),
    ),
    home: Scaffold(
      body: Center(
        child: TextButton(onPressed: onTap, child: const Text('Open')),
      ),
    ),
  );

  for (final reduce in [false, true]) {
    testWidgets('intro covers the app, then goes away (reduce: $reduce)', (
      tester,
    ) async {
      var taps = 0, lifted = 0;
      await tester.pumpWidget(app(() => taps++, reduce: reduce));
      AppIntro.whenLifted(() => lifted++);
      // Tests draw nothing, so the opening starts by its timeout.
      await tester.pump(const Duration(seconds: 3));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));
      await tester.tap(find.text('Open'), warnIfMissed: false);
      expect(find.byKey(const ValueKey('app-intro')), findsOneWidget);
      expect((taps, lifted, AppIntro.covering.value), (0, 0, true));

      await tester.pump(const Duration(milliseconds: 750));
      await tester.pump();
      expect((lifted, AppIntro.covering.value), (1, false));
      await tester.tap(find.text('Open'));
      expect(taps, 1);

      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('app-intro')), findsNothing);
    });
  }

  test('whenLifted runs at once without an intro', () {
    var ran = false;
    AppIntro.whenLifted(() => ran = true);
    expect(ran, isTrue);
  });
}
