import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/auth/login_screen.dart';

void main() {
  for (final size in [const Size(720, 1640), const Size(720, 900)]) {
    testWidgets('login lays out at ${size.height ~/ 2}dp tall', (tester) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(theme: AppTheme.dark, home: const LoginScreen()),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Sign in to\nMeteoric'), findsOneWidget);
      expect(find.text('Sign in'), findsOneWidget);
      expect(find.byType(TextField), findsNWidgets(2));
    });
  }

  testWidgets('empty or bad input is caught before any network call', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(theme: AppTheme.dark, home: const LoginScreen()),
    );
    await tester.tap(find.text('Sign in'));
    await tester.pump();
    expect(find.text('Enter your email.'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'nope');
    await tester.tap(find.text('Sign in'));
    await tester.pump();
    expect(find.text('Enter a valid email.'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'a@b.co');
    await tester.tap(find.text('Sign in'));
    await tester.pump();
    expect(find.text('Enter your password.'), findsOneWidget);
  });
}
