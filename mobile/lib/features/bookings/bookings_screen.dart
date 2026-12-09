import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/list_kit.dart';
import 'booking_detail_screen.dart';
import 'bookings_helpers.dart';

class BookingsScreen extends StatefulWidget {
  const BookingsScreen({super.key});

  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

/// Normalizes a raw Cal.com v2 booking row:
/// - attendee lives in the `attendees` array (first entry)
/// - `id` is numeric, `uid` is the string key
DateTime? _startOf(Map<String, dynamic> booking) {
  final s = booking['start'] ?? booking['startTime'];
  if (s == null) return null;
  return DateTime.tryParse('$s')?.toLocal();
}

bool _sameDay(DateTime a, DateTime b) =>
    a.year == b.year && a.month == b.month && a.day == b.day;

class _BookingsScreenState extends State<BookingsScreen> {
  List<Map<String, dynamic>> _bookings = [];
  bool _loading = true;
  Object? _error;

  final _search = TextEditingController();
  String _status = 'all';
  bool _calendarMode = false;
  DateTime _selectedDay = DateTime.now();

  /// Booking uids with an inline accept/reject in flight.
  final Set<String> _acting = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  /// [silent] keeps current content on screen while refreshing.
  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final res = await ApiClient.instance.bookingsList();
      if (mounted) {
        setState(() {
          _bookings = ((res['bookings'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _loading = false;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  /// Opens the detail screen; refreshes silently when it reports changes.
  Future<void> _openDetail(Map<String, dynamic> booking) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => BookingDetailScreen(booking: booking)),
    );
    if (!mounted) return;
    if (changed == true) _load(silent: true);
  }

  List<Map<String, dynamic>> get _filtered {
    final q = _search.text.trim().toLowerCase();
    return _bookings.where((b) {
      final status = '${b['status'] ?? 'pending'}'.toLowerCase();
      if (_status != 'all' && status != _status) {
        return false;
      }
      if (q.isEmpty) return true;
      final attendee = attendeeOf(b);
      final haystack = [
        attendee['name'],
        attendee['email'],
        b['title'],
        b['description'],
        b['location'],
        b['eventTypeId'],
      ].where((v) => v != null).map((v) => '$v'.toLowerCase()).join(' ');
      return haystack.contains(q);
    }).toList()..sort((a, b) {
      final sa = '${a['start'] ?? a['startTime'] ?? ''}';
      final sb = '${b['start'] ?? b['startTime'] ?? ''}';
      return sb.compareTo(sa);
    });
  }

  /// Bookings falling on the selected calendar day, chronological order.
  List<Map<String, dynamic>> get _selectedDayBookings {
    final rows =
        _bookings.where((b) {
          final start = _startOf(b);
          return start != null && _sameDay(start, _selectedDay);
        }).toList()..sort((a, b) {
          final sa = _startOf(a)!;
          final sb = _startOf(b)!;
          return sa.compareTo(sb);
        });
    return rows;
  }

  Future<void> _exportCsv() async {
    try {
      Toast.info(context, 'Exporting...');
      final rows = _calendarMode ? _selectedDayBookings : _filtered;
      await CsvExport.share(
        filename: CsvExport.datedName('bookings'),
        rows: [
          ['Attendee', 'Email', 'Phone', 'Event', 'Start', 'Status'],
          ...rows.map((b) {
            final attendee = attendeeOf(b);
            return [
              '${attendee['name'] ?? ''}',
              '${attendee['email'] ?? ''}',
              '${attendee['phoneNumber'] ?? attendee['phone'] ?? ''}',
              shortTitle(b['title'] as String?),
              csvDate(b['start'] ?? b['startTime']),
              '${b['status'] ?? 'pending'}',
            ];
          }),
        ],
      );
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    }
  }

  /// Inline Accept / Reject from the pending block. Reject asks first.
  Future<void> _reply(Map<String, dynamic> booking, String status) async {
    final uid = '${booking['uid'] ?? booking['id'] ?? ''}';
    if (uid.isEmpty || _acting.contains(uid)) return;
    if (status == 'rejected') {
      final name = '${attendeeOf(booking)['name'] ?? 'this guest'}';
      final ok = await showConfirmDialog(
        context,
        title: 'Reject booking?',
        message: '$name will be told the slot is declined.',
        confirmLabel: 'Reject',
        destructive: true,
        icon: LucideIcons.calendar_x,
      );
      if (!ok || !mounted) return;
    }
    setState(() => _acting.add(uid));
    try {
      await ApiClient.instance.bookingStatus(uid, status);
      if (!mounted) return;
      Toast.success(
        context,
        status == 'accepted' ? 'Booking accepted' : 'Booking rejected',
      );
      await _load(silent: true);
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    } finally {
      if (mounted) setState(() => _acting.remove(uid));
    }
  }

  @override
  Widget build(BuildContext context) {
    return UnfocusOnTap(
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: 64,
          titleSpacing: 16,
          title: ScreenTitle(
            'Bookings',
            count: _loading || _error != null ? null : _bookings.length,
          ),
          actions: [
            BarIcon(
              icon: _calendarMode
                  ? LucideIcons.list
                  : LucideIcons.calendar_days,
              tooltip: _calendarMode ? 'List view' : 'Calendar view',
              onPressed: () => setState(() => _calendarMode = !_calendarMode),
            ),
            MoreMenu(
              actions: [
                MenuAction('Export CSV', LucideIcons.file_down, _exportCsv),
                MenuAction('Refresh', LucideIcons.refresh_cw, _load),
              ],
            ),
            const SizedBox(width: 4),
          ],
        ),
        body: _loading
            ? const SkeletonList()
            : _error != null
            ? ErrorStateView(error: _error, onRetry: _load)
            : _calendarMode
            ? _buildCalendarBody()
            : _buildListBody(),
      ),
    );
  }

  // ── Calendar mode ───────────────────────────────────────────────────────

  Widget _buildCalendarBody() {
    final dayRows = _selectedDayBookings;
    return RefreshIndicator(
      onRefresh: () => _load(silent: true),
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        children: [
          _MonthCalendar(
            bookings: _bookings,
            selected: _selectedDay,
            onSelect: (d) => setState(() => _selectedDay = d),
          ),
          SectionHead(_dayLabel(_selectedDay)),
          if (dayRows.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: Text(
                'No bookings on ${DateFormat('MMM d').format(_selectedDay)}.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 14,
                  fontFamily: 'Satoshi',
                ),
              ),
            )
          else
            ListGroup(
              children: [
                for (final b in dayRows)
                  _AgendaRow(booking: b, onTap: () => _openDetail(b)),
              ],
            ),
        ],
      ),
    );
  }

  // ── List mode ───────────────────────────────────────────────────────────

  Widget _buildListBody() {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
          child: SearchField(
            controller: _search,
            hint: 'Search name, email, event',
            onChanged: (_) => setState(() {}),
            onClear: () => setState(_search.clear),
          ),
        ),
        SizedBox(
          height: 38,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            children: [
              for (final entry in const [
                MapEntry('all', 'All'),
                MapEntry('pending', 'Pending'),
                MapEntry('accepted', 'Accepted'),
                MapEntry('rejected', 'Rejected'),
                MapEntry('cancelled', 'Cancelled'),
              ])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: AppChip(
                    label: entry.value,
                    selected: _status == entry.key,
                    onTap: () => setState(() => _status = entry.key),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 4),
        Expanded(child: _buildList()),
      ],
    );
  }

  static String _dayLabel(DateTime d) {
    final now = DateTime.now();
    if (_sameDay(d, now)) return 'Today';
    if (_sameDay(d, now.add(const Duration(days: 1)))) return 'Tomorrow';
    if (_sameDay(d, now.subtract(const Duration(days: 1)))) return 'Yesterday';
    return DateFormat(d.year == now.year ? 'EEE, d MMM' : 'EEE, d MMM yyyy')
        .format(d);
  }

  Widget _buildList() {
    final rows = _filtered;
    if (rows.isEmpty) {
      final filtered = _status != 'all' || _search.text.trim().isNotEmpty;
      return filtered
          ? EmptyState(
              title: 'No bookings match',
              message: 'Nothing matches this status or search.',
              icon: LucideIcons.funnel_x,
              action: 'Clear filters',
              onAction: () => setState(() {
                _search.clear();
                _status = 'all';
              }),
            )
          : const EmptyState(
              title: 'No bookings yet',
              message: 'Calls booked through Cal.com show up here.',
              icon: LucideIcons.calendar,
            );
    }

    // Pending pinned on top (soonest first); the rest as an agenda:
    // upcoming days ascending, then past days newest first.
    final today = DateTime.now();
    final startOfToday = DateTime(today.year, today.month, today.day);
    // A pending booking whose time has passed can't be accepted any more:
    // it drops into the agenda instead of asking for a reply.
    bool needsReply(Map<String, dynamic> b) =>
        _isPending(b) && !(_startOf(b)?.isBefore(today) ?? false);
    final pending = rows.where(needsReply).toList()..sort(_cmpStart);
    final rest = rows.where((b) => !needsReply(b)).toList();
    final upcoming =
        rest
            .where((b) => !(_startOf(b)?.isBefore(startOfToday) ?? true))
            .toList()
          ..sort(_cmpStart);
    final past =
        rest.where((b) => _startOf(b)?.isBefore(startOfToday) ?? true).toList()
          ..sort((a, b) => _cmpStart(b, a));

    final children = <Widget>[];
    if (pending.isNotEmpty) {
      children
        ..add(SectionHead('Needs a reply · ${pending.length}'))
        ..add(
          ListGroup(
            children: [
              for (final b in pending)
                _PendingRow(
                  booking: b,
                  busy: _acting.contains('${b['uid'] ?? b['id'] ?? ''}'),
                  onTap: () => _openDetail(b),
                  onAccept: () => _reply(b, 'accepted'),
                  onReject: () => _reply(b, 'rejected'),
                ),
            ],
          ),
        );
    }
    void addDays(List<Map<String, dynamic>> list) {
      DateTime? day;
      var group = <Widget>[];
      void flush() {
        if (group.isEmpty) return;
        children
          ..add(SectionHead(day == null ? 'No date' : _dayLabel(day)))
          ..add(ListGroup(children: group));
        group = <Widget>[];
      }

      for (final b in list) {
        final s = _startOf(b);
        final d = s == null ? null : DateTime(s.year, s.month, s.day);
        if (group.isNotEmpty && d != day) flush();
        day = d;
        group.add(_AgendaRow(booking: b, onTap: () => _openDetail(b)));
      }
      flush();
    }

    addDays(upcoming);
    addDays(past);

    return RefreshIndicator(
      onRefresh: () => _load(silent: true),
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        children: children,
      ),
    );
  }

  static bool _isPending(Map<String, dynamic> b) {
    final s = '${b['status'] ?? 'pending'}'.toLowerCase();
    return s == 'pending' || s == 'awaiting';
  }

  static int _cmpStart(Map<String, dynamic> a, Map<String, dynamic> b) {
    final sa = _startOf(a);
    final sb = _startOf(b);
    // Undated rows sink to the end.
    if (sa == null || sb == null) {
      return (sa == null ? 1 : 0) - (sb == null ? 1 : 0);
    }
    return sa.compareTo(sb);
  }
}

/// Start time as a two-line column: "11:30" over "AM".
class _TimeColumn extends StatelessWidget {
  const _TimeColumn(this.start);

  final DateTime? start;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 48,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            start == null ? '—' : DateFormat('h:mm').format(start!),
            style: AppText.display(
              TextStyle(
                color: AppColors.text,
                fontSize: 16,
                fontWeight: FontWeight.w600,
              ),
              tabular: true,
            ),
          ),
          if (start != null)
            Text(
              DateFormat('a').format(start!),
              style: TextStyle(
                color: AppColors.textFaint,
                fontSize: 11,
                fontWeight: FontWeight.w700,
                fontFamily: 'Satoshi',
              ),
            ),
        ],
      ),
    );
  }
}

String _eventLine(Map<String, dynamic> booking) {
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
  ].join(' · ');
}

int? _minutes(Map<String, dynamic> b) {
  final s = _startOf(b);
  final e = DateTime.tryParse('${b['end'] ?? b['endTime'] ?? ''}');
  if (s == null || e == null) return null;
  return e.toLocal().difference(s).inMinutes;
}

class _AgendaRow extends StatelessWidget {
  const _AgendaRow({required this.booking, required this.onTap});

  final Map<String, dynamic> booking;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final attendee = attendeeOf(booking);
    final name = '${attendee['name'] ?? '—'}';
    final status = Status.get(
      Status.bookings,
      '${booking['status'] ?? 'pending'}'.toLowerCase(),
    );
    final line = _eventLine(booking);
    return ListRow(
      semanticLabel: 'Booking with $name, ${status.label}',
      onTap: onTap,
      leading: _TimeColumn(_startOf(booking)),
      title: name,
      subtitle: line.isEmpty ? '${attendee['email'] ?? ''}' : line,
      trailing: StatusBadge(meta: status),
    );
  }
}

class _PendingRow extends StatelessWidget {
  const _PendingRow({
    required this.booking,
    required this.busy,
    required this.onTap,
    required this.onAccept,
    required this.onReject,
  });

  final Map<String, dynamic> booking;
  final bool busy;
  final VoidCallback onTap;
  final VoidCallback onAccept;
  final VoidCallback onReject;

  @override
  Widget build(BuildContext context) {
    final attendee = attendeeOf(booking);
    final name = '${attendee['name'] ?? '—'}';
    final start = _startOf(booking);
    final when = start == null
        ? 'No time set'
        : '${_BookingsScreenState._dayLabel(start)} · '
              '${DateFormat('h:mm a').format(start)}';
    final line = _eventLine(booking);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ListRow(
          semanticLabel: 'Pending booking with $name',
          onTap: onTap,
          leading: Avatar(name),
          title: name,
          subtitle: [when, if (line.isNotEmpty) line].join(' · '),
          chevron: true,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
          child: Row(
            children: [
              Expanded(
                child: SizedBox(
                  height: 40,
                  child: OutlinedButton(
                    onPressed: busy ? null : onReject,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.red,
                      side: BorderSide(color: AppColors.border),
                      shape: RoundedRectangleBorder(
                        borderRadius: AppRadius.inputAll,
                      ),
                    ),
                    child: const Text('Reject'),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: SizedBox(
                  height: 40,
                  child: FilledButton(
                    onPressed: busy ? null : onAccept,
                    style: FilledButton.styleFrom(
                      shape: RoundedRectangleBorder(
                        borderRadius: AppRadius.inputAll,
                      ),
                    ),
                    child: busy
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('Accept'),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

// ── Month calendar ────────────────────────────────────────────────────────

/// Minimal monochrome month grid — days with bookings carry a dot under the
/// number; today gets an outline; the selected day fills with accent.
class _MonthCalendar extends StatefulWidget {
  const _MonthCalendar({
    required this.bookings,
    required this.selected,
    required this.onSelect,
  });

  final List<Map<String, dynamic>> bookings;
  final DateTime selected;
  final ValueChanged<DateTime> onSelect;

  @override
  State<_MonthCalendar> createState() => _MonthCalendarState();
}

class _MonthCalendarState extends State<_MonthCalendar> {
  late DateTime _month = DateTime(widget.selected.year, widget.selected.month);

  static const _weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  @override
  void didUpdateWidget(covariant _MonthCalendar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!_sameDay(widget.selected, oldWidget.selected) ||
        widget.selected.month != _month.month ||
        widget.selected.year != _month.year) {
      _month = DateTime(widget.selected.year, widget.selected.month);
    }
  }

  void _shift(int months) {
    setState(() {
      _month = DateTime(_month.year, _month.month + months);
    });
  }

  @override
  Widget build(BuildContext context) {
    // Days of this month that contain at least one booking.
    final markedDays = <int>{};
    for (final b in widget.bookings) {
      final start = _startOf(b);
      if (start != null &&
          start.year == _month.year &&
          start.month == _month.month) {
        markedDays.add(start.day);
      }
    }

    final firstOffset = (_month.weekday + 6) % 7; // Monday-first grid
    final daysInMonth = DateUtils.getDaysInMonth(_month.year, _month.month);
    final totalCells = ((firstOffset + daysInMonth) / 7).ceil() * 7;
    final now = DateTime.now();

    return Container(
      margin: const EdgeInsets.only(top: 4),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.xlAll,
        border: Border.all(color: AppColors.border),
      ),
      padding: const EdgeInsets.fromLTRB(8, 6, 8, 10),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              IconButton(
                tooltip: 'Previous month',
                icon: Icon(
                  LucideIcons.chevron_left,
                  size: 18,
                  color: AppColors.textMuted,
                ),
                onPressed: () => _shift(-1),
              ),
              Expanded(
                child: Text(
                  DateFormat('MMMM yyyy').format(_month),
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Next month',
                icon: Icon(
                  LucideIcons.chevron_right,
                  size: 18,
                  color: AppColors.textMuted,
                ),
                onPressed: () => _shift(1),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              for (final w in _weekdays)
                Expanded(
                  child: Center(
                    child: Text(
                      w,
                      style: TextStyle(
                        color: AppColors.textFaint,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 6),
          for (var row = 0; row < totalCells ~/ 7; row++)
            Row(
              children: [
                for (var col = 0; col < 7; col++)
                  _cell(
                    row * 7 + col,
                    firstOffset,
                    daysInMonth,
                    now,
                    markedDays,
                  ),
              ],
            ),
        ],
      ),
    );
  }

  Widget _cell(
    int index,
    int firstOffset,
    int daysInMonth,
    DateTime now,
    Set<int> markedDays,
  ) {
    final dayNum = index - firstOffset + 1;
    if (dayNum < 1 || dayNum > daysInMonth) {
      return const Expanded(child: SizedBox(height: 46));
    }
    final date = DateTime(_month.year, _month.month, dayNum);
    final isToday = _sameDay(date, now);
    final isSelected = _sameDay(date, widget.selected);
    final hasBookings = markedDays.contains(dayNum);

    return Expanded(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => widget.onSelect(date),
        child: SizedBox(
          height: 46,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 32,
                height: 32,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: isSelected
                      ? AppColors.accent
                      : isToday
                      ? AppColors.accentSoft
                      : Colors.transparent,
                ),
                child: Text(
                  '$dayNum',
                  style: TextStyle(
                    color: isSelected
                        ? AppColors.onAccent
                        : isToday
                        ? AppColors.accent
                        : AppColors.text,
                    fontSize: 13.5,
                    fontWeight: isSelected || isToday
                        ? FontWeight.w700
                        : FontWeight.w500,
                    fontFeatures: const [FontFeature.tabularFigures()],
                    fontFamily: 'Satoshi',
                  ),
                ),
              ),
              const SizedBox(height: 3),
              Container(
                width: 4,
                height: 4,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: hasBookings ? AppColors.accent : Colors.transparent,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
