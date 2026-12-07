import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/shared/widgets/slide_to_confirm.dart';

void main() {
  Future<int Function()> pump(WidgetTester tester) async {
    var confirmed = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Center(
            child: SizedBox(
              width: 320,
              child: SlideToConfirm(
                label: 'Slide to mark paid',
                onConfirmed: () => confirmed++,
              ),
            ),
          ),
        ),
      ),
    );
    return () => confirmed;
  }

  testWidgets('a tap or a short drag does not confirm', (tester) async {
    final confirmed = await pump(tester);
    await tester.tap(find.byKey(const Key('slide-knob')));
    await tester.drag(
      find.byKey(const Key('slide-knob')),
      const Offset(100, 0),
    );
    await tester.pumpAndSettle();
    expect(confirmed(), 0);
  });

  testWidgets('dragging to the end confirms exactly once', (tester) async {
    final confirmed = await pump(tester);
    await tester.drag(
      find.byKey(const Key('slide-knob')),
      const Offset(400, 0),
    );
    await tester.pumpAndSettle();
    await tester.drag(
      find.byKey(const Key('slide-knob')),
      const Offset(400, 0),
    );
    await tester.pumpAndSettle();
    expect(confirmed(), 1);
  });
}
