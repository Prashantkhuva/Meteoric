import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/invoices/invoice_detail_screen.dart';

void main() {
  testWidgets('a partly paid invoice shows its payments and what is left', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.dark,
        home: const InvoiceDetailScreen(
          invoice: {
            'id': 1,
            'invoice_number': 'INV-0001',
            'status': 'partial',
            'currency': 'INR',
            'tax': 0,
            'total': 60000,
            'received': 20000,
            'balance': 40000,
            'items': [
              {'description': 'Design', 'quantity': 1, 'rate': 60000},
            ],
            'payments': [
              {
                'id': 7,
                'amount': 20000,
                'paid_at': '2026-12-28T00:00:00Z',
                'method': 'UPI',
                'note': null,
              },
            ],
            'client': {'name': 'Sample Client'},
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Still to pay'), findsOneWidget);
    expect(find.textContaining('40,000'), findsOneWidget);
    expect(find.textContaining('UPI'), findsOneWidget);
    expect(find.byTooltip('Remove payment'), findsOneWidget);

    // The form starts from the balance, not the total, and takes a date.
    await tester.tap(find.text('Part payment'));
    await tester.pumpAndSettle();
    expect(find.text('40000.00'), findsOneWidget);
    await tester.tap(find.text('Received today'));
    await tester.pumpAndSettle();
    expect(find.byType(DatePickerDialog), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
