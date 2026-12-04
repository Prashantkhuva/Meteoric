import '../../core/api_client.dart';
import 'lead_search_models.dart';

/// Messages shown to the user. Kept here so the screen and the tests agree.
const leadSearchLimitReached =
    "This month's search limit is reached. Try next month.";
const leadSearchTurnedOff = 'Lead search abhi band hai.';
const leadSearchCheckInput = 'Check the search details and try again.';

/// A lead search failure with a message the user can read.
class LeadSearchException implements Exception {
  const LeadSearchException(this.message, {this.status = 0});

  final String message;

  /// HTTP status from the API (400, 429, 503 ...). 0 when unknown.
  final int status;

  @override
  String toString() => message;
}

/// Transport seam. The real one forwards to [ApiClient]; tests use a fake.
abstract class LeadSearchApi {
  Future<Map<String, dynamic>> usage();
  Future<Map<String, dynamic>> jobs();
  Future<Map<String, dynamic>> createJob(Map<String, dynamic> body);
  Future<Map<String, dynamic>> cities(String q);
  Future<Map<String, dynamic>> categories(String q);
}

class ApiLeadSearchApi implements LeadSearchApi {
  const ApiLeadSearchApi();

  @override
  Future<Map<String, dynamic>> usage() => ApiClient.instance.leadSearchUsage();

  @override
  Future<Map<String, dynamic>> jobs() => ApiClient.instance.leadSearchJobs();

  @override
  Future<Map<String, dynamic>> createJob(Map<String, dynamic> body) =>
      ApiClient.instance.leadSearchCreateJob(body);

  @override
  Future<Map<String, dynamic>> cities(String q) =>
      ApiClient.instance.leadSearchCities(q);

  @override
  Future<Map<String, dynamic>> categories(String q) =>
      ApiClient.instance.leadSearchCategories(q);
}

class LeadSearchRepository {
  const LeadSearchRepository([this._api = const ApiLeadSearchApi()]);

  final LeadSearchApi _api;

  Future<BudgetState> usage() async {
    final body = await _api.usage();
    return BudgetState.fromJson(body);
  }

  Future<List<SearchJob>> jobs() async {
    final body = await _api.jobs();
    final rows = (body['jobs'] as List?) ?? const [];
    return rows
        .whereType<Map>()
        .map((e) => SearchJob.fromJson(e.cast<String, dynamic>()))
        .toList();
  }

  /// Queues a search. Returns the new job id.
  ///
  /// Maps the API errors the screen must show:
  /// - 400: a fixed "check the details" message; the raw server text is not shown.
  /// - 429: budget blocked.
  /// - 503: kill switch off, or budget unreadable (fail closed).
  /// 401 and 403 are rethrown as [ApiException] so the app's session and
  /// permission flow handles them, as on every other screen.
  Future<int> createJob({
    required String city,
    required String category,
    required int maxResults,
    required bool forceRefresh,
  }) async {
    try {
      final body = await _api.createJob({
        'city': city,
        'category': category,
        'maxResults': maxResults,
        'forceRefresh': forceRefresh,
      });
      return _int(body['id']);
    } on ApiException catch (e) {
      throw switch (e.status) {
        400 => const LeadSearchException(leadSearchCheckInput, status: 400),
        429 => const LeadSearchException(leadSearchLimitReached, status: 429),
        503 => const LeadSearchException(leadSearchTurnedOff, status: 503),
        _ => e,
      };
    }
  }

  Future<List<String>> cities(String q) async {
    final body = await _api.cities(q);
    return _labels(body);
  }

  Future<List<String>> categories(String q) async {
    final body = await _api.categories(q);
    return _labels(body);
  }

  static List<String> _labels(Map<String, dynamic> body) {
    final rows = (body['suggestions'] as List?) ?? const [];
    return rows
        .map((e) {
          if (e is String) return e;
          if (e is Map && e['label'] is String) return e['label'] as String;
          return null;
        })
        .whereType<String>()
        .toList();
  }

  static int _int(Object? v) => v is num ? v.toInt() : int.tryParse('$v') ?? 0;
}
