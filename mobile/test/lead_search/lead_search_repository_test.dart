import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/api_client.dart';
import 'package:meteoric_admin/features/lead_search/lead_search_controller.dart';
import 'package:meteoric_admin/features/lead_search/lead_search_models.dart';
import 'package:meteoric_admin/features/lead_search/lead_search_repository.dart';

import 'fake_lead_search_api.dart';

void main() {
  group('LeadSearchRepository.createJob error mapping', () {
    Future<LeadSearchException> failWith(Object error) async {
      final api = FakeLeadSearchApi()..createError = error;
      final repo = LeadSearchRepository(api);
      try {
        await repo.createJob(
          city: 'Rajkot',
          category: 'Clinic',
          maxResults: 20,
          forceRefresh: false,
        );
      } on LeadSearchException catch (e) {
        return e;
      }
      fail('expected LeadSearchException');
    }

    test('429 maps to the budget-blocked message', () async {
      final e = await failWith(apiError(429));
      expect(e.status, 429);
      expect(e.message, leadSearchLimitReached);
    });

    test(
      '503 maps to the kill-switch message, not the raw server text',
      () async {
        final e = await failWith(
          apiError(503, 'Lead search creation is disabled.'),
        );
        expect(e.status, 503);
        expect(e.message, leadSearchTurnedOff);
        expect(e.message, 'Lead search abhi band hai.');
      },
    );

    test('400 shows the fixed message, never the raw server text', () async {
      final e = await failWith(
        apiError(400, 'City is longer than 80 characters.'),
      );
      expect(e.status, 400);
      expect(e.message, leadSearchCheckInput);
      expect(e.message, isNot(contains('80')));
    });

    test('401 is rethrown as ApiException for the session flow', () async {
      final api = FakeLeadSearchApi()..createError = apiError(401, 'expired');
      final repo = LeadSearchRepository(api);
      expect(
        () => repo.createJob(
          city: 'Rajkot',
          category: 'Clinic',
          maxResults: 20,
          forceRefresh: false,
        ),
        throwsA(
          isA<ApiException>().having((e) => e.isAuthError, 'isAuthError', true),
        ),
      );
    });

    test('success sends camelCase body and returns the job id', () async {
      final api = FakeLeadSearchApi();
      final id = await LeadSearchRepository(api).createJob(
        city: 'Rajkot',
        category: 'Clinic',
        maxResults: 10,
        forceRefresh: true,
      );
      expect(id, 42);
      expect(api.lastCreateBody, {
        'city': 'Rajkot',
        'category': 'Clinic',
        'maxResults': 10,
        'forceRefresh': true,
      });
    });
  });

  group('parsing', () {
    test('budget level from the usage body', () {
      final warn = BudgetState.fromJson({
        'used': 190,
        'limit': 230,
        'percent': 83,
        'level': 'warning',
      });
      expect(warn.level, BudgetLevel.warning);
      expect(warn.isBlocked, isFalse);

      final blocked = BudgetState.fromJson({
        'used': 230,
        'limit': 230,
        'percent': 100,
        'level': 'blocked',
      });
      expect(blocked.isBlocked, isTrue);
    });

    test('active only for pending and running jobs', () {
      expect(SearchJob.fromJson(jobRow(1, 'pending')).isActive, isTrue);
      expect(SearchJob.fromJson(jobRow(1, 'running')).isActive, isTrue);
      expect(SearchJob.fromJson(jobRow(1, 'done')).isActive, isFalse);
      expect(SearchJob.fromJson(jobRow(1, 'failed')).isActive, isFalse);
    });

    test('city and category suggestions come back as labels', () async {
      final api = FakeLeadSearchApi();
      final repo = LeadSearchRepository(api);
      expect(await repo.cities('ra'), ['Rajkot, Gujarat, India']);
      expect(await repo.categories('de'), ['Dental clinic']);
    });
  });

  group('LeadSearchController submit errors', () {
    Future<LeadSearchController> withCreateError(Object error) async {
      final api = FakeLeadSearchApi()..createError = error;
      return LeadSearchController(repository: LeadSearchRepository(api));
    }

    Future<bool> submitValid(LeadSearchController c) => c.submit(
      city: 'Rajkot',
      category: 'Clinic',
      maxResultsText: '',
      forceRefresh: false,
    );

    testWidgets('403 shows "Not permitted" inline', (tester) async {
      final c = await withCreateError(apiError(403, 'raw forbidden text'));
      expect(await submitValid(c), isFalse);
      expect(c.submitError, 'Not permitted');
      expect(c.loadError, isNull, reason: 'not a session problem');
      c.dispose();
    });

    testWidgets('401 shows "Session expired" and raises the session view', (
      tester,
    ) async {
      final c = await withCreateError(apiError(401, 'expired'));
      expect(await submitValid(c), isFalse);
      expect(c.submitError, 'Session expired');
      expect(c.loadError, isA<ApiException>());
      expect((c.loadError as ApiException).isAuthError, isTrue);
      c.dispose();
    });

    testWidgets('500 shows the mapped title, not the raw server text', (
      tester,
    ) async {
      final c = await withCreateError(apiError(500, 'column x does not exist'));
      expect(await submitValid(c), isFalse);
      expect(c.submitError, 'Server unavailable');
      c.dispose();
    });
  });

  group('LeadSearchController polling', () {
    testWidgets('polls every 15 s while a job is pending, stops at done', (
      tester,
    ) async {
      final api = FakeLeadSearchApi()..jobRows = [jobRow(1, 'pending')];
      final c = LeadSearchController(repository: LeadSearchRepository(api));

      await c.refresh();
      expect(api.jobsCalls, 1);

      await tester.pump(const Duration(seconds: 15));
      expect(api.jobsCalls, 2, reason: 'first poll tick');

      api.jobRows = [jobRow(1, 'done')];
      await tester.pump(const Duration(seconds: 15));
      expect(api.jobsCalls, 3, reason: 'tick that sees done');
      expect(c.jobs.single.status, 'done');

      await tester.pump(const Duration(seconds: 60));
      expect(api.jobsCalls, 3, reason: 'no polling once nothing is active');

      c.dispose();
    });

    testWidgets('pause stops polling and dispose cancels the timer', (
      tester,
    ) async {
      final api = FakeLeadSearchApi()..jobRows = [jobRow(1, 'running')];
      final c = LeadSearchController(repository: LeadSearchRepository(api));
      await c.refresh();

      c.pause();
      await tester.pump(const Duration(seconds: 45));
      expect(api.jobsCalls, 1, reason: 'paused in background');

      c.resume();
      await tester.pump();
      final callsAfterResume = api.jobsCalls;
      c.dispose();
      await tester.pump(const Duration(seconds: 45));
      expect(api.jobsCalls, callsAfterResume, reason: 'no calls after dispose');
    });

    testWidgets('blocked budget disables submit and sends nothing', (
      tester,
    ) async {
      final api = FakeLeadSearchApi()
        ..usageBody = {
          'used': 230,
          'limit': 230,
          'percent': 100,
          'level': 'blocked',
        };
      final c = LeadSearchController(repository: LeadSearchRepository(api));
      await c.refresh();

      expect(c.canSubmit, isFalse);
      final ok = await c.submit(
        city: 'Rajkot',
        category: 'Clinic',
        maxResultsText: '',
        forceRefresh: false,
      );
      expect(ok, isFalse);
      expect(api.createCalls, 0);
      expect(c.submitError, leadSearchLimitReached);
      c.dispose();
    });

    testWidgets('max results 0 and 51 fail before any request', (tester) async {
      final api = FakeLeadSearchApi();
      final c = LeadSearchController(repository: LeadSearchRepository(api));
      for (final bad in ['0', '51', 'abc']) {
        final ok = await c.submit(
          city: 'Rajkot',
          category: 'Clinic',
          maxResultsText: bad,
          forceRefresh: false,
        );
        expect(ok, isFalse);
        expect(c.submitError, 'Max results must be between 1 and 50.');
      }
      expect(api.createCalls, 0);
      c.dispose();
    });
  });
}
