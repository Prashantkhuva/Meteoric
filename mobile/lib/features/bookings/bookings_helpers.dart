Map<String, dynamic> attendeeOf(Map<String, dynamic> booking) {
  final list = booking['attendees'];
  if (list is List && list.isNotEmpty && list.first is Map) {
    return (list.first as Map).cast<String, dynamic>();
  }
  if (booking['attendee'] is Map) {
    return (booking['attendee'] as Map).cast<String, dynamic>();
  }
  return const <String, dynamic>{};
}

String shortTitle(String? title) {
  if (title == null) return '';
  final idx = title.indexOf(' between ');
  return idx > -1 ? title.substring(0, idx) : title;
}

/// Start time on this phone's clock. Cal.com has sent both field names.
DateTime? bookingStart(Map<String, dynamic> booking) =>
    DateTime.tryParse('${booking['start'] ?? booking['startTime']}')?.toLocal();

bool sameDay(DateTime a, DateTime b) =>
    a.year == b.year && a.month == b.month && a.day == b.day;

int? _minutes(Map<String, dynamic> b) {
  final s = bookingStart(b);
  final e = DateTime.tryParse('${b['end'] ?? b['endTime'] ?? ''}');
  if (s == null || e == null) return null;
  return e.toLocal().difference(s).inMinutes;
}

/// "Discovery call, 30 min".
String eventLine(Map<String, dynamic> booking) {
  // "Discovery call with Nikhil Rao" -> "Discovery call": the row shows the name.
  final name = '${attendeeOf(booking)['name'] ?? ''}';
  var title = shortTitle(booking['title'] as String?);
  if (name.isNotEmpty && title.endsWith(' with $name')) {
    title = title.substring(0, title.length - ' with $name'.length);
  }
  final duration = (booking['duration'] as num?)?.toInt() ?? _minutes(booking);
  return [
    if (title.isNotEmpty) title,
    if (duration != null && duration > 0) '$duration min',
  ].join(', ');
}
