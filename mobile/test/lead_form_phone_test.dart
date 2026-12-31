import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/features/leads/lead_form_screen.dart';

void main() {
  Future<void> open(WidgetTester tester, [Map<String, dynamic>? lead]) async {
    tester.view.physicalSize = const Size(320, 720);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(home: LeadFormScreen(lead: lead)));
    await tester.pumpAndSettle();
  }

  testWidgets('a new lead starts at +91 and another country can be picked', (
    tester,
  ) async {
    await open(tester);
    expect(find.text('+91'), findsOneWidget);
    await tester.tap(find.text('+91'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last, 'Emirates');
    await tester.pumpAndSettle();
    await tester.tap(find.text('United Arab Emirates'));
    await tester.pumpAndSettle();
    expect(find.text('+971'), findsOneWidget);
    expect(find.text('+91'), findsNothing);
  });

  testWidgets('a stored number shows its own code', (tester) async {
    await open(tester, {'id': 1, 'name': 'A', 'phone': '+44 7700 900123'});
    expect(find.text('+44'), findsOneWidget);
    expect(find.text('7700900123'), findsOneWidget);
  });
}
