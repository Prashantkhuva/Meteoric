import 'package:meteoric_admin/core/api_client.dart';
import 'package:meteoric_admin/features/lead_search/lead_search_repository.dart';

/// In-memory [LeadSearchApi]. Set [createError] / [usageError] to simulate
/// API failures; [jobRows] is what GET /jobs returns.
class FakeLeadSearchApi implements LeadSearchApi {
  Map<String, dynamic> usageBody = {
    'used': 0,
    'limit': 230,
    'percent': 0,
    'level': 'ok',
  };
  Object? usageError;
  List<Map<String, dynamic>> jobRows = [];
  Object? createError;

  int jobsCalls = 0;
  int createCalls = 0;
  Map<String, dynamic>? lastCreateBody;
  final cityQueries = <String>[];
  final categoryQueries = <String>[];
  List<Map<String, dynamic>> cityRows = [
    {'label': 'Rajkot, Gujarat, India'},
  ];
  List<Map<String, dynamic>> categoryRows = [
    {'label': 'Dental clinic'},
  ];

  @override
  Future<Map<String, dynamic>> usage() async {
    if (usageError != null) throw usageError!;
    return usageBody;
  }

  @override
  Future<Map<String, dynamic>> jobs() async {
    jobsCalls++;
    return {'jobs': jobRows};
  }

  @override
  Future<Map<String, dynamic>> createJob(Map<String, dynamic> body) async {
    createCalls++;
    lastCreateBody = body;
    if (createError != null) throw createError!;
    return {'id': 42, 'status': 'pending'};
  }

  @override
  Future<Map<String, dynamic>> cities(String q) async {
    cityQueries.add(q);
    return {'suggestions': cityRows};
  }

  @override
  Future<Map<String, dynamic>> categories(String q) async {
    categoryQueries.add(q);
    return {'suggestions': categoryRows};
  }
}

Map<String, dynamic> jobRow(int id, String status) => {
  'id': id,
  'city': 'Rajkot',
  'category': 'Clinic',
  'status': status,
  'result_count': status == 'done' ? 12 : null,
  'from_cache': false,
  'error': status == 'failed' ? 'SerpAPI timeout' : null,
  'created_at': '2026-12-03T10:00:00Z',
  'finished_at': null,
};

ApiException apiError(int status, [String message = 'server said no']) =>
    ApiException(message, status: status);
