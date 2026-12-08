import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/shared/widgets/otp_boxes.dart';

void main() {
  testWidgets('six digits complete the code and fire onCompleted once', (
    tester,
  ) async {
    final controller = TextEditingController();
    final done = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Padding(
            padding: const EdgeInsets.all(20),
            child: OtpBoxes(controller: controller, onCompleted: done.add),
          ),
        ),
      ),
    );
    await tester.pump();

    controller.text = '48291';
    await tester.pump(const Duration(milliseconds: 500));
    expect(done, isEmpty);

    controller.text = '482916';
    await tester.pumpAndSettle();
    expect(done, ['482916']);
  });

  testWidgets('non-digits are dropped and extra digits are cut to six', (
    tester,
  ) async {
    final controller = TextEditingController();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: OtpBoxes(controller: controller)),
      ),
    );
    controller.text = '4a8-2916999';
    await tester.pumpAndSettle();
    expect(controller.text, '482916');
  });
}
