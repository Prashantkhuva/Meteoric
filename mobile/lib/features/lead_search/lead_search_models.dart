// Models for the lead search API (`/api/admin/lead-search/*`).
// Parsing is defensive: missing or odd fields fall back to safe defaults
// instead of throwing, so one bad row does not blank the whole list.

enum BudgetLevel { ok, warning, blocked }

class BudgetState {
  const BudgetState({
    required this.used,
    required this.limit,
    required this.percent,
    required this.level,
  });

  final int used;
  final int limit;
  final int percent;
  final BudgetLevel level;

  factory BudgetState.fromJson(Map<String, dynamic> json) {
    final level = switch (json['level']) {
      'blocked' => BudgetLevel.blocked,
      'warning' => BudgetLevel.warning,
      _ => BudgetLevel.ok,
    };
    return BudgetState(
      used: _int(json['used']),
      limit: _int(json['limit'], fallback: 230),
      percent: _int(json['percent']),
      level: level,
    );
  }

  bool get isBlocked => level == BudgetLevel.blocked;
}

class SearchJob {
  const SearchJob({
    required this.id,
    required this.city,
    required this.category,
    required this.status,
    this.resultCount,
    this.fromCache = false,
    this.error,
    this.createdAt,
    this.finishedAt,
  });

  final int id;
  final String city;
  final String category;
  final String status;
  final int? resultCount;
  final bool fromCache;
  final String? error;
  final String? createdAt;
  final String? finishedAt;

  factory SearchJob.fromJson(Map<String, dynamic> json) {
    return SearchJob(
      id: _int(json['id']),
      city: (json['city'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      status: (json['status'] ?? 'pending').toString(),
      resultCount: json['result_count'] == null
          ? null
          : _int(json['result_count']),
      fromCache: json['from_cache'] == true,
      error: json['error'] as String?,
      createdAt: json['created_at'] as String?,
      finishedAt: json['finished_at'] as String?,
    );
  }

  /// Still being worked on by the Railway worker. Only these rows get polled.
  bool get isActive => status == 'pending' || status == 'running';

  String get statusLabel => switch (status) {
    'pending' => 'Pending',
    'running' => 'Running',
    'done' => 'Done',
    'failed' => 'Failed',
    'cancelled' => 'Cancelled',
    _ => status,
  };
}

int _int(Object? value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value) ?? fallback;
  return fallback;
}
