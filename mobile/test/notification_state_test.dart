import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/notification_state.dart';

Map<String, dynamic> _n(int id, String at, {bool read = false}) => {
  'id': id,
  'title': 'N$id',
  'created_at': at,
  'is_read': read,
};

void main() {
  final state = NotificationState.instance;
  late List<Map<String, dynamic>> server;
  late List<String> alerts;
  late bool failSend;

  setUp(() {
    state.reset();
    server = [];
    alerts = [];
    failSend = false;
    state.fetch = () async => {
      'data': [for (final n in server) Map<String, dynamic>.of(n)],
      'unreadCount': server.where((n) => n['is_read'] == false).length,
    };
    state.alertUser = (title, _) async => alerts.add(title);
    state.send = (ids) async {
      if (failSend) throw Exception('offline');
    };
  });

  test(
    'launch never alerts old unread; only new arrivals alert once',
    () async {
      server = [_n(1, '2026-12-01T10:00:00Z')];
      await state.refresh(alert: false); // launch
      await state.refresh(); // next poll, nothing new
      expect(alerts, isEmpty);
      expect(state.unread, 1);

      server = [_n(2, '2026-12-02T10:00:00Z'), ...server];
      await state.refresh();
      await state.refresh();
      expect(alerts, ['N2']);
      expect(state.unread, 2);
    },
  );

  test('new item already read elsewhere does not alert', () async {
    server = [_n(1, '2026-12-01T10:00:00Z')];
    await state.refresh(alert: false);
    server = [_n(2, '2026-12-02T10:00:00Z', read: true), ...server];
    await state.refresh();
    expect(alerts, isEmpty);
  });

  test('markRead drops the badge at once and undoes on failure', () async {
    server = [_n(1, '2026-12-01T10:00:00Z'), _n(2, '2026-12-02T10:00:00Z')];
    await state.refresh(alert: false);
    await state.markRead(state.items.first);
    expect(state.unread, 1);
    expect(state.items.first['is_read'], true);

    failSend = true;
    await expectLater(state.markRead(state.items.last), throwsException);
    expect(state.unread, 1);
    expect(state.items.last['is_read'], false);
  });

  test('markAllRead clears everything and restores on failure', () async {
    server = [_n(1, '2026-12-01T10:00:00Z'), _n(2, '2026-12-02T10:00:00Z')];
    await state.refresh(alert: false);
    failSend = true;
    await expectLater(state.markAllRead(), throwsException);
    expect(state.unread, 2);
    failSend = false;
    await state.markAllRead();
    expect(state.unread, 0);
    expect(state.items.every((n) => n['is_read'] == true), isTrue);
  });
}
