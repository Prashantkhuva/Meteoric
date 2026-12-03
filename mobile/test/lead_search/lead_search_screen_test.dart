import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/api_client.dart';
import 'package:meteoric_admin/core/theme.dart';
import 'package:meteoric_admin/features/lead_search/lead_search_controller.dart';
import 'package:meteoric_admin/features/lead_search/lead_search_repository.dart';
import 'package:meteoric_admin/features/lead_search/lead_search_screen.dart';

import 'fake_lead_search_api.dart';

Future<LeadSearchController> pumpScreen(
  WidgetTester tester,
  FakeLeadSearchApi api,
) async {
  final c = LeadSearchController(repository: LeadSearchRepository(api));
  await tester.pumpWidget(MaterialApp(home: LeadSearchScreen(controller: c)));
  await tester.pump();
  return c;
}

Finder runButton() => find.widgetWithText(FilledButton, 'Run search');

void main() {
  testWidgets('budget bar shows used / limit and warning colour', (
    tester,
  ) async {
    final api = FakeLeadSearchApi()
      ..usageBody = {
        'used': 190,
        'limit': 230,
        'percent': 83,
        'level': 'warning',
      };
    final c = await pumpScreen(tester, api);

    expect(find.text('190 / 230 searches this month'), findsOneWidget);
    final bar = tester.widget<LinearProgressIndicator>(
      find.byType(LinearProgressIndicator),
    );
    expect(bar.color, AppColors.amber);
    expect(runButton(), findsOneWidget);
    expect(tester.widget<FilledButton>(runButton()).onPressed, isNotNull);
    c.dispose();
  });

  testWidgets('blocked budget shows message and disables Run search', (
    tester,
  ) async {
    final api = FakeLeadSearchApi()
      ..usageBody = {
        'used': 230,
        'limit': 230,
        'percent': 100,
        'level': 'blocked',
      };
    final c = await pumpScreen(tester, api);

    expect(find.text(leadSearchLimitReached), findsOneWidget);
    expect(tester.widget<FilledButton>(runButton()).onPressed, isNull);
    c.dispose();
  });

  testWidgets(
    'autocomplete: no request under 2 letters, one after 200 ms, tap sets label',
    (tester) async {
      final api = FakeLeadSearchApi();
      final c = await pumpScreen(tester, api);
      final cityField = find.byType(TextField).first;

      await tester.enterText(cityField, 'r');
      await tester.pump(const Duration(milliseconds: 300));
      expect(api.cityQueries, isEmpty);

      await tester.enterText(cityField, 'ra');
      await tester.pump(const Duration(milliseconds: 199));
      expect(api.cityQueries, isEmpty, reason: 'still inside debounce');

      await tester.pump(const Duration(milliseconds: 1));
      await tester.pump();
      expect(api.cityQueries, ['ra']);

      await tester.tap(find.text('Rajkot, Gujarat, India'));
      await tester.pump();
      expect(
        tester.widget<TextField>(cityField).controller!.text,
        'Rajkot, Gujarat, India',
      );
      c.dispose();
    },
  );

  testWidgets('free text is kept as typed when no suggestion is picked', (
    tester,
  ) async {
    final api = FakeLeadSearchApi();
    final c = await pumpScreen(tester, api);
    final cityField = find.byType(TextField).first;

    await tester.enterText(cityField, 'Mysuru Nagar');
    await tester.pump(const Duration(milliseconds: 250));
    await tester.pump();
    expect(
      tester.widget<TextField>(cityField).controller!.text,
      'Mysuru Nagar',
    );
    c.dispose();
  });

  testWidgets('max results 0 is rejected before any request', (tester) async {
    final api = FakeLeadSearchApi();
    final c = await pumpScreen(tester, api);

    await tester.enterText(find.byType(TextField).at(0), 'Rajkot');
    await tester.enterText(find.byType(TextField).at(1), 'Clinic');
    await tester.enterText(find.byType(TextField).at(2), '0');
    await tester.pump(const Duration(milliseconds: 300));
    await tester.ensureVisible(runButton());
    await tester.tap(runButton());
    await tester.pump();

    expect(find.text('Max results must be between 1 and 50.'), findsOneWidget);
    expect(api.createCalls, 0);
    c.dispose();
  });

  testWidgets('POST 503 shows the kill-switch message and keeps the input', (
    tester,
  ) async {
    final api = FakeLeadSearchApi()
      ..createError = ApiException(
        'Lead search creation is disabled.',
        status: 503,
      );
    final c = await pumpScreen(tester, api);

    await tester.enterText(find.byType(TextField).at(0), 'Rajkot');
    await tester.enterText(find.byType(TextField).at(1), 'Clinic');
    await tester.pump(const Duration(milliseconds: 300));
    await tester.ensureVisible(runButton());
    await tester.tap(runButton());
    await tester.pump();
    await tester.pump();

    expect(find.text(leadSearchTurnedOff), findsOneWidget);
    expect(
      tester.widget<TextField>(find.byType(TextField).at(0)).controller!.text,
      'Rajkot',
    );
    c.dispose();
  });

  testWidgets('recent searches list shows status, results and errors', (
    tester,
  ) async {
    final api = FakeLeadSearchApi()
      ..jobRows = [jobRow(1, 'done'), jobRow(2, 'failed')];
    final c = await pumpScreen(tester, api);
    await tester.pump();

    expect(find.text('Clinic · Rajkot'), findsNWidgets(2));
    expect(find.text('Done · 12 results'), findsOneWidget);
    expect(find.text('Failed'), findsOneWidget);
    expect(find.text('SerpAPI timeout'), findsOneWidget);
    c.dispose();
  });
}
