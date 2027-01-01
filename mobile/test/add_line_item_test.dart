import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/invoices/invoice_form_screen.dart';
import 'package:meteoric_admin/features/proposals/proposal_form_screen.dart';

void main() {
  testWidgets('InvoiceFormScreen: Add item adds a row', (tester) async {
    await tester.pumpWidget(
      MaterialApp(theme: AppTheme.dark, home: const InvoiceFormScreen()),
    );
    // Allow initState network calls to fail fast (no host in tests).
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump();

    expect(
      find.text('No line items yet. Add what you are billing for.'),
      findsOneWidget,
    );

    await tester.tap(find.text('Add item'));
    await tester.pump();

    expect(
      find.byKey(const ValueKey('item_0')),
      findsOneWidget,
      reason: 'first line item row must appear after tap',
    );
  });

  testWidgets('InvoiceFormScreen: Add item works with focused field', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(theme: AppTheme.dark, home: const InvoiceFormScreen()),
    );
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump();

    // Focus something first — keyboard-open path.
    await tester.scrollUntilVisible(
      find.byType(TextFormField),
      100,
      scrollable: find.byType(Scrollable).first,
    );
    final taxField = find.byType(TextFormField).first;
    await tester.tap(taxField);
    await tester.pump();

    // Focusing scrolls the list; bring the button back before tapping.
    await tester.scrollUntilVisible(
      find.text('Add item'),
      -100,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pump();
    await tester.tap(find.text('Add item'));
    await tester.pump();

    expect(find.byKey(const ValueKey('item_0')), findsOneWidget);
  });

  testWidgets('ProposalFormScreen: Add line adds a row', (tester) async {
    await tester.pumpWidget(
      MaterialApp(theme: AppTheme.dark, home: const ProposalFormScreen()),
    );
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump();

    expect(
      find.text('No line items yet. Add one to price this proposal.'),
      findsOneWidget,
    );

    await tester.tap(find.text('Add line'));
    await tester.pump();

    expect(find.byKey(const ValueKey('pricing_0')), findsOneWidget);
  });
}
