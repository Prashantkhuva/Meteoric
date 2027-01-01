import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/onboarding/onboarding_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  testWidgets('the focused field stays visible above the keyboard', (t) async {
    SharedPreferences.setMockInitialValues({});
    await t.runAsync(
      () => Supabase.initialize(
        url: 'https://x.supabase.co',
        publishableKey: 'k',
        authOptions: const FlutterAuthClientOptions(
          localStorage: EmptyLocalStorage(),
          detectSessionInUri: false,
        ),
      ),
    );
    // A phone of 360 x 804 with a 328 high keyboard.
    t.view.physicalSize = const Size(1080, 2412);
    t.view.devicePixelRatio = 3;
    addTearDown(t.view.reset);

    await t.pumpWidget(
      MaterialApp(theme: AppTheme.dark, home: const OnboardingScreen()),
    );
    await t.pumpAndSettle();
    t.widget<PageView>(find.byType(PageView)).controller!.jumpToPage(1);
    await t.pumpAndSettle();

    for (final hint in ['New password', 'Confirm password']) {
      final field = find.descendant(
        of: find.ancestor(
          of: find.text(hint),
          matching: find.byWidgetPredicate(
            (w) => '${w.runtimeType}' == 'AuthField',
          ),
        ),
        matching: find.byType(TextField),
      );
      await t.showKeyboard(field);
      t.view.viewInsets = const FakeViewPadding(bottom: 984);
      await t.pumpAndSettle();

      final button = t.getRect(find.widgetWithText(AccentButton, 'Continue'));
      expect(button.bottom, closeTo(804 - 328 - 14, 1), reason: hint);
      expect(t.getRect(field).top, greaterThan(40), reason: hint);
      expect(t.getRect(field).bottom, lessThan(button.top), reason: hint);
    }
  });
}
