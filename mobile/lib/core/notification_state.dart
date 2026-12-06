import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';

import 'api_client.dart';
import 'notification_service.dart';

/// Single source of truth for notifications: the list, the unread count and
/// read/unread changes. The bell badge and NotificationsScreen both read it,
/// so marking something read updates every place at once.
///
/// Heads-up alerts fire only for notifications that arrive while the app is
/// in the foreground. Launch, resume and FCM refreshes never alert: what came
/// in meanwhile was already pushed by FCM, and the badge shows the count.
class NotificationState extends ChangeNotifier {
  NotificationState._();
  static final NotificationState instance = NotificationState._();

  List<Map<String, dynamic>> _items = const [];
  int _unread = 0;
  bool _loaded = false;
  Object? _error;
  Timer? _timer;
  Future<void>? _inFlight;

  // Server + heads-up calls; tests swap them for fakes. Defaults are static
  // tear-offs: closures in field initializers crash the AOT snapshotter.
  @visibleForTesting
  Future<Map<String, dynamic>> Function() fetch = _fetch;

  /// Marks [ids] read; null marks everything read.
  @visibleForTesting
  Future<void> Function(List<int>? ids) send = _send;

  @visibleForTesting
  Future<void> Function(String title, String? body) alertUser = _alert;

  static Future<Map<String, dynamic>> _fetch() =>
      ApiClient.instance.notificationsList();

  static Future<void> _send(List<int>? ids) => ids == null
      ? ApiClient.instance.notificationsMarkAllRead()
      : ApiClient.instance.notificationsMarkRead(ids);

  static Future<void> _alert(String title, String? body) =>
      NotificationService.instance.show(title: title, body: body);

  /// Newest created_at seen so far. Only items after it can alert.
  DateTime? _watermark;

  List<Map<String, dynamic>> get items => _items;
  int get unread => _unread;
  bool get loaded => _loaded;

  /// Last load error while nothing is loaded yet; null once a load succeeds.
  Object? get error => _loaded ? null : _error;

  /// Polls every 60s while the app is in the foreground. Safe to call again
  /// (e.g. on resume): refreshes at once without alerting.
  void startPolling() {
    if (_timer != null) return;
    unawaited(refresh(alert: false));
    _timer = Timer.periodic(const Duration(seconds: 60), (_) => refresh());
  }

  /// Called when the app goes to the background; FCM covers that time.
  void stopPolling() {
    _timer?.cancel();
    _timer = null;
  }

  /// Reloads the list. [alert] false: only catch up, no heads-up.
  /// Concurrent calls share one request so nothing alerts twice.
  Future<void> refresh({bool alert = true}) =>
      _inFlight ??= _poll(alert).whenComplete(() => _inFlight = null);

  Future<void> _poll(bool alert) async {
    try {
      final res = await fetch();
      final items = ((res['data'] as List?) ?? const [])
          .map((e) => (e as Map).cast<String, dynamic>())
          .toList();
      _items = items;
      _unread =
          (res['unreadCount'] as num?)?.toInt() ?? items.where(isUnread).length;
      _loaded = true;
      _error = null;
      notifyListeners();
      await _alertNew(items, alert);
    } catch (err) {
      _error = err;
      if (!_loaded) notifyListeners();
    }
  }

  Future<void> _alertNew(List<Map<String, dynamic>> items, bool alert) async {
    final since = _watermark;
    DateTime? latest;
    final fresh = <Map<String, dynamic>>[];
    for (final item in items) {
      final at = _createdAt(item);
      if (at == null) continue;
      if (latest == null || at.isAfter(latest)) latest = at;
      if (since != null && at.isAfter(since) && isUnread(item)) {
        fresh.add(item);
      }
    }
    if (latest != null && (since == null || latest.isAfter(since))) {
      _watermark = latest;
    }
    if (!alert || since == null) return;
    // Oldest first so the newest ends up on top of the shade.
    for (final item in fresh.reversed.take(3)) {
      await alertUser(
        '${item['title'] ?? 'Alert'}',
        '${item['body'] ?? ''}'.isEmpty ? null : '${item['body']}',
      );
    }
  }

  /// Marks one notification read at once; undone if the server refuses.
  Future<void> markRead(Map<String, dynamic> item) async {
    final id = item['id'] is num ? (item['id'] as num).toInt() : null;
    if (id == null || !isUnread(item)) return;
    _setRead([item], true);
    try {
      await send([id]);
    } catch (_) {
      _setRead([item], false);
      rethrow;
    }
  }

  /// Marks everything read at once; undone if the server refuses.
  Future<void> markAllRead() async {
    final was = _items.where(isUnread).toList();
    final hidden = math.max(0, _unread - was.length); // unread beyond the list
    _setRead(was, true);
    _unread = 0;
    notifyListeners();
    try {
      await send(null);
    } catch (_) {
      _setRead(was, false);
      _unread += hidden;
      notifyListeners();
      rethrow;
    }
  }

  void _setRead(List<Map<String, dynamic>> items, bool read) {
    for (final item in items) {
      item['is_read'] = read;
    }
    _unread = math.max(0, _unread + (read ? -items.length : items.length));
    notifyListeners();
  }

  /// Clears everything on sign-out so the next account starts fresh.
  void reset() {
    stopPolling();
    _items = const [];
    _unread = 0;
    _loaded = false;
    _error = null;
    _watermark = null;
    notifyListeners();
  }

  static bool isUnread(Map<String, dynamic> item) => item['is_read'] == false;

  static DateTime? _createdAt(Map<String, dynamic> item) =>
      DateTime.tryParse('${item['created_at']}')?.toLocal();
}
