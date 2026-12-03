import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../core/api_client.dart';
import 'lead_search_models.dart';
import 'lead_search_repository.dart';

/// Recent-search rows are polled every 15 s while any row is pending or running.
const leadSearchPollInterval = Duration(seconds: 15);

const leadSearchDefaultMaxResults = 20;
const leadSearchMaxResultsLimit = 50;

/// State for the Run search screen: budget bar, recent jobs, submit, polling.
/// Polling stops by itself once no row is active, and [pause] stops it when
/// the app goes to the background.
class LeadSearchController extends ChangeNotifier {
  LeadSearchController({
    LeadSearchRepository? repository,
    this.pollInterval = leadSearchPollInterval,
  }) : repository = repository ?? const LeadSearchRepository();

  final LeadSearchRepository repository;
  final Duration pollInterval;

  BudgetState? budget;
  List<SearchJob> jobs = const [];
  bool loading = false;
  Object? loadError;
  bool submitting = false;
  String? submitError;

  bool _paused = false;
  bool _disposed = false;
  Timer? _timer;

  bool get isBlocked => budget?.isBlocked ?? false;

  /// Run button state. Blocked budget or an in-flight submit disables it.
  bool get canSubmit => !submitting && !isBlocked;

  Future<void> refresh() async {
    loading = true;
    loadError = null;
    _notify();
    try {
      budget = await repository.usage();
      jobs = await repository.jobs();
    } catch (e) {
      loadError = e;
    }
    loading = false;
    _notify();
    _schedulePoll();
  }

  /// Polling tick: reload only the job list, keep the last good list on error.
  Future<void> refreshJobs() async {
    try {
      jobs = await repository.jobs();
    } catch (_) {
      // Keep the last list; the next tick retries while rows are active.
    }
    _notify();
    _schedulePoll();
  }

  void pause() {
    _paused = true;
    _timer?.cancel();
    _timer = null;
  }

  void resume() {
    _paused = false;
    refreshJobs();
  }

  /// Validates the form, then queues a search. Returns true when queued.
  /// Validation runs before any request, so bad input never reaches the API.
  Future<bool> submit({
    required String city,
    required String category,
    required String maxResultsText,
    required bool forceRefresh,
  }) async {
    submitError = null;
    final c = city.trim();
    final k = category.trim();
    final text = maxResultsText.trim();
    final maxResults = text.isEmpty
        ? leadSearchDefaultMaxResults
        : int.tryParse(text);

    if (c.length < 2) {
      return _fail('Enter a city (at least 2 letters).');
    }
    if (k.length < 2) {
      return _fail('Enter a business type (at least 2 letters).');
    }
    if (maxResults == null ||
        maxResults < 1 ||
        maxResults > leadSearchMaxResultsLimit) {
      return _fail(
        'Max results must be between 1 and $leadSearchMaxResultsLimit.',
      );
    }
    if (isBlocked) return _fail(leadSearchLimitReached);

    submitting = true;
    _notify();
    try {
      await repository.createJob(
        city: c,
        category: k,
        maxResults: maxResults,
        forceRefresh: forceRefresh,
      );
    } on LeadSearchException catch (e) {
      submitting = false;
      return _fail(e.message);
    } on ApiException catch (e) {
      submitting = false;
      // 401 goes to the app's session-expired view; every other status stays inline.
      if (e.isAuthError) loadError = e;
      return _fail(e.title);
    }

    submitting = false;
    try {
      budget = await repository.usage();
    } catch (_) {
      // Budget bar keeps the last value; the server re-checks on the next submit.
    }
    await refreshJobs();
    return true;
  }

  bool _fail(String message) {
    submitError = message;
    _notify();
    return false;
  }

  void _schedulePoll() {
    _timer?.cancel();
    _timer = null;
    if (_disposed || _paused || !jobs.any((j) => j.isActive)) return;
    _timer = Timer(pollInterval, refreshJobs);
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _timer?.cancel();
    _timer = null;
    super.dispose();
  }
}
