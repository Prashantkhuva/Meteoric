import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/shared/widgets/list_kit.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/dashboard/dashboard_screen.dart';
import 'package:meteoric_admin/shared/widgets/rolling_number.dart';

Map<String, dynamic> _fixture({bool empty = false, bool payments = true}) {
  final months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    'conversionRate': empty ? '0' : '19',
    'userName': 'work.prashantkhuva',
    'stats': {
      'totalLeads': empty ? 0 : 1248,
      'inquiryLeads': empty ? 0 : 400,
      'discoveryLeads': empty ? 0 : 300,
      'proposalLeads': empty ? 0 : 200,
      'inProgressLeads': empty ? 0 : 100,
      'completedLeads': empty ? 0 : 200,
      'lostLeads': empty ? 0 : 48,
      'totalClients': empty ? 0 : 140,
      'clientsMom': empty ? 0 : 12,
      'leadsMomChange': empty ? null : -8.4,
      'revenueMomChange': empty ? null : 18.2,
      'totalProjects': empty ? 0 : 36,
      'activeProjects': empty ? 0 : 4,
      'totalRevenue': 0,
      'totalOutstanding': 0,
      'totalRevenueInr': empty ? 0 : 98765432,
      'totalOutstandingInr': empty ? 0 : 1286000,
      'overdueTotalInr': empty ? 0 : 240000,
      if (!empty && payments)
        'payments': [
          for (final (day, inr) in [
            (1, 40000),
            (2, 10000),
            (3, 30000),
            (4, 20000),
          ])
            {
              'at': DateTime(2026, 12, day, 23, 30).toUtc().toIso8601String(),
              'paid': 0,
              'paidInr': inr,
            },
        ],
      if (!empty)
        'revenuePeriods': {
          'week': {'paid': 0, 'prev': 0, 'paidInr': 62000, 'prevInr': 0},
          'month': {'paid': 0, 'prev': 0, 'paidInr': 248500, 'prevInr': 210000},
          'year': {
            'paid': 0,
            'prev': 0,
            'paidInr': 3120000,
            'prevInr': 1560000,
          },
        },
      'monthlyRevenue': [
        for (var i = 0; i < months.length; i++)
          {
            'month': months[i],
            'paid': 0,
            'outstanding': 0,
            'paidInr': empty ? 0 : 200000.0 * (i + 1) + 48500,
            'outstandingInr': 0,
          },
      ],
      'monthlyLeadData': [
        for (final m in months) {'month': m, 'leads': 10, 'won': empty ? 0 : 3},
      ],
      'overdueInvoices': empty
          ? []
          : [
              {
                'id': 42,
                'invoice_number': 'INV-0042',
                'total': 24000,
                'currency': 'INR',
                'status': 'overdue',
                'client': {'name': 'Northwind Foods Private Limited'},
              },
            ],
      'recentLeads': empty
          ? []
          : [
              {
                'id': 1,
                'name': 'Riya Kapoor with a very long name indeed',
                'company': 'Bloom Studio',
                'status': 'inquiry',
                'created_at': '2026-12-04T10:00:00Z',
              },
            ],
      'recentClients': empty
          ? []
          : [
              {
                'id': 2,
                'name': 'Lumen Labs',
                'status': 'active',
                'created_at': '2026-12-03T10:00:00Z',
              },
            ],
      'recentInvoices': empty
          ? []
          : [
              {
                'id': 3,
                'invoice_number': 'INV-0045',
                'total': 1248500,
                'currency': 'INR',
                'status': 'paid',
                'client': {'name': 'Lumen Labs'},
                'created_at': '2026-12-02T10:00:00Z',
              },
            ],
    },
  };
}

Future<void> _pump(
  WidgetTester tester,
  Map<String, dynamic> data, {
  double textScale = 1,
  List<Map<String, dynamic>> followUps = const [],
  List<Map<String, dynamic>> needsMove = const [],
  DateTime? now,
}) async {
  tester.view.physicalSize = const Size(720, 1640);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.dark,
      home: MediaQuery(
        data: MediaQueryData(
          size: const Size(360, 820),
          textScaler: TextScaler.linear(textScale),
        ),
        child: Scaffold(
          body: DashboardContent(
            data: data,
            followUps: followUps,
            needsMove: needsMove,
            unread: 3,
            profileName: 'Prashant Khuva',
            now: now ?? DateTime(2026, 12, 4, 19),
            onOpen: (_, {from}) {},
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

/// An amount shown as rolling digits.
Finder _rolling(String text) =>
    find.byWidgetPredicate((w) => w is RollingNumber && w.text == text);

void main() {
  for (final scale in [1.0, 1.3]) {
    testWidgets('full data lays out without overflow at text scale $scale', (
      tester,
    ) async {
      await _pump(
        tester,
        _fixture(),
        textScale: scale,
        followUps: [
          {
            'id': 9,
            'name': 'Aarav Mehta',
            'company': 'Bloom Studio',
            'follow_up_at': '2026-12-04',
            'follow_up_time': '11:30',
            'status': 'discovery',
          },
        ],
      );
      expect(tester.takeException(), isNull);
      expect(find.text('Good evening, Prashant'), findsOneWidget);
      expect(find.text('Follow up with Aarav Mehta'), findsOneWidget);
      expect(
        find.text('Northwind Foods Private Limited is late to pay'),
        findsOneWidget,
      );

      // Scroll the rest into view; overflow would throw here too.
      await tester.drag(find.byType(ListView), const Offset(0, -2000));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Lead pipeline'), findsOneWidget);
      expect(find.text('Latest'), findsOneWidget);
    });
  }

  testWidgets('hero period switch changes the collected figure', (
    tester,
  ) async {
    await _pump(tester, _fixture());
    expect(find.text('collected in December'), findsOneWidget);
    expect(
      find.text('18% more than November'),
      findsOneWidget,
    ); // (248500 - 210000) / 210000

    await tester.tap(find.text('Year'));
    await tester.pumpAndSettle();
    expect(find.text('collected in 2026'), findsOneWidget);
    expect(find.text('100% more than 2025'), findsOneWidget);

    expect(find.text('Week'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('custom dates total the picked days, both included', (
    tester,
  ) async {
    await _pump(tester, _fixture());
    Future<void> pick(DateTimeRange? range) async {
      await tester.tap(find.text('Custom'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Choose dates'));
      await tester.pumpAndSettle();
      final dialog = find.byType(DateRangePickerDialog);
      expect(dialog, findsOneWidget);
      Navigator.of(tester.element(dialog)).pop(range);
      await tester.pumpAndSettle();
    }

    // Closing the picker changes nothing.
    await pick(null);
    expect(find.text('collected in December'), findsOneWidget);

    await pick(
      DateTimeRange(start: DateTime(2026, 12, 3), end: DateTime(2026, 12, 4)),
    );
    expect(_rolling('₹50,000'), findsOneWidget);
    expect(find.text('3 Dec to 4 Dec'), findsOneWidget);
    expect(find.text('Same as the 2 days before'), findsOneWidget);

    // Tapping Custom again changes the dates.
    final day = DateTime(2026, 12, 2);
    await pick(DateTimeRange(start: day, end: day));
    expect(_rolling('₹10,000'), findsOneWidget);
    expect(find.text('collected on 2 Dec'), findsOneWidget);
    expect(find.text('75% less than the day before'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('custom date shortcuts end today, or cover last month', (
    tester,
  ) async {
    await _pump(tester, _fixture());
    for (final (name, dates, paid) in [
      ('Last month', '1 Nov 2026 to 30 Nov 2026', '₹0'),
      ('Last 3 months', '5 Sep 2026 to 4 Dec 2026', '₹1,00,000'),
      ('Last 6 months', '5 Jun 2026 to 4 Dec 2026', '₹1,00,000'),
      ('Last 365 days', '5 Dec 2025 to 4 Dec 2026', '₹1,00,000'),
    ]) {
      await tester.tap(find.text('Custom'));
      await tester.pumpAndSettle();
      expect(find.text(dates), findsOneWidget);
      await tester.tap(find.text(name));
      await tester.pumpAndSettle();
      expect(find.text('Choose dates'), findsNothing);
      expect(_rolling(paid), findsOneWidget);
    }
    expect(find.text('5 Dec 2025 to 4 Dec 2026'), findsOneWidget);

    // Opened again, the one in use is marked.
    await tester.tap(find.text('Custom'));
    await tester.pumpAndSettle();
    expect(
      tester
          .widgetList<ListRow>(find.byType(ListRow))
          .where((r) => r.selected && r.trailing != null)
          .map((r) => r.title),
      ['Last 365 days'],
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('a 3 month shortcut from the 31st starts on the 1st', (
    tester,
  ) async {
    await _pump(tester, _fixture(), now: DateTime(2026, 5, 31, 19));
    await tester.tap(find.text('Custom'));
    await tester.pumpAndSettle();
    expect(find.text('1 Mar 2026 to 31 May 2026'), findsOneWidget);
  });

  testWidgets('no custom dates with an API that sends no payments', (
    tester,
  ) async {
    await _pump(tester, _fixture(payments: false));
    expect(find.text('Year'), findsOneWidget);
    expect(find.text('Custom'), findsNothing);
  });

  testWidgets('empty data shows all clear, no pipeline or activity', (
    tester,
  ) async {
    await _pump(tester, _fixture(empty: true));
    expect(tester.takeException(), isNull);
    expect(find.text('All clear'), findsOneWidget);
    expect(find.text('Lead pipeline'), findsNothing);
    expect(find.text('Latest'), findsNothing);
  });

  testWidgets(
    'needs-your-move card lists your moves and counts the waiting ones',
    (tester) async {
      await _pump(
        tester,
        _fixture(),
        needsMove: const [
          {
            'client_id': 1,
            'client_name': 'Asha',
            'project': 'Site',
            'label': 'Countersign the contract',
            'turn': 'you',
          },
          {
            'client_id': 2,
            'client_name': 'Ravi',
            'project': 'App',
            'label': 'Waiting for the client to sign',
            'turn': 'client',
          },
        ],
      );
      expect(tester.takeException(), isNull);
      expect(find.text('Your move'), findsOneWidget);
      expect(find.text('Asha, Site'), findsOneWidget);
      expect(find.text('Ravi, App'), findsNothing);
      expect(
        find.text('1 client is waiting on you, 1 waiting on clients'),
        findsOneWidget,
      );
    },
  );

  testWidgets('no needs-your-move card when nothing is yours to do', (
    tester,
  ) async {
    await _pump(tester, _fixture());
    expect(find.text('Your move'), findsNothing);
  });
}
