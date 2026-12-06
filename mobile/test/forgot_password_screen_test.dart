import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/auth/forgot_password_screen.dart';
import 'package:meteoric_admin/features/auth/login_screen.dart';

void main() {
  Future<void> pump(WidgetTester tester, Widget home) async {
    tester.view.physicalSize = const Size(720, 1640);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: home));
    await tester.pumpAndSettle();
  }

  testWidgets('login links to reset with the typed email', (tester) async {
    await pump(tester, const LoginScreen());
    await tester.enterText(find.byType(TextField).first, 'a@b.co');
    await tester.tap(find.text('Forgot password?'));
    await tester.pumpAndSettle();
    expect(find.text('Reset password'), findsOneWidget);
    expect(find.text('a@b.co'), findsOneWidget);
  });

  testWidgets('rejects an invalid email without calling auth', (tester) async {
    // auth is null: a network call here would throw, so reaching the
    // validation message proves none was made.
    await pump(tester, const ForgotPasswordScreen(email: 'nope'));
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('Enter a valid email address.'), findsOneWidget);
  });
}
