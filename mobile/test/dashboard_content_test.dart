import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/dashboard/dashboard_screen.dart';

Map<String, dynamic> _fixture({bool empty = false}) {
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
            now: DateTime(2026, 12, 4, 19),
            onOpen: (_, {from}) {},
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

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

    await tester.tap(find.text('Week'));
    await tester.pumpAndSettle();
    expect(find.text('in the last 7 days'), findsOneWidget);
    // No previous-week income, so no change badge.
    expect(find.textContaining('100%'), findsNothing);
    expect(find.textContaining('18%'), findsNothing);
    expect(tester.takeException(), isNull);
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
