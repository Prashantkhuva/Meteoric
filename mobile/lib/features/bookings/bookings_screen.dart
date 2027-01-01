import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/data_cache.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';
import 'booking_detail_screen.dart';
import 'bookings_helpers.dart';

/// Calls booked through Cal.com: a week to tap through, then the day's calls.
class BookingsScreen extends StatefulWidget {
  const BookingsScreen({super.key});

  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

class _BookingsScreenState extends State<BookingsScreen> {
  List<Map<String, dynamic>> _bookings = [];
  bool _loading = true;
  Object? _error;
  late final StreamSubscription<String> _changes;

  final _search = TextEditingController();
  bool _searching = false;
  String _status = 'all';
  bool _month = false;
  DateTime _day = DateTime.now();

  /// Booking uids with an inline accept/reject in flight.
  final Set<String> _acting = {};

  @override
  void initState() {
    super.initState();
    _load();
    _changes = DataCache.instance.changes.listen((prefix) {
      if (prefix == 'bookings') _load(silent: true);
    });
  }

  @override
  void dispose() {
    _changes.cancel();
    _search.dispose();
    super.dispose();
  }

  void _apply(Map<String, dynamic> res) => _bookings = [
    for (final e in (res['bookings'] as List?) ?? const [])
      (e as Map).cast<String, dynamic>(),
  ];

  /// [silent] keeps current content on screen while refreshing.
  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final res = silent
          ? await DataCache.instance.fetchFresh(
              key: 'bookings',
              fetch: ApiClient.instance.bookingsList,
            )
          : (await DataCache.instance.getOrFetch(
              key: 'bookings',
              fetch: ApiClient.instance.bookingsList,
              ttl: const Duration(minutes: 3),
              onRevalidated: (fresh) {
                if (mounted) setState(() => _apply(fresh));
              },
            )).$1;
      if (!mounted) return;
      setState(() {
        _apply(res ?? const {});
        _error = null;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      // A failed refresh keeps the calls that are already on screen.
      if (silent && _bookings.isNotEmpty) {
        Toast.error(context, '$err');
        return;
      }
      setState(() {
        _error = err;
        _loading = false;
      });
    }
  }

  void _openDetail(Map<String, dynamic> booking) =>
      Navigator.of(context)
          .push<bool>(AppMotion.page(BookingDetailScreen(booking: booking)));

  bool get _filtering => _status != 'all' || _search.text.trim().isNotEmpty;

  /// Calls that match the search and status, soonest first.
  List<Map<String, dynamic>> get _matching {
    final q = _search.text.trim().toLowerCase();
    return _bookings.where((b) {
      final status = '${b['status'] ?? 'pending'}'.toLowerCase();
      if (_status != 'all' && status != _status) return false;
      if (q.isEmpty) return true;
      final attendee = attendeeOf(b);
      return [
        attendee['name'],
        attendee['email'],
        b['title'],
        b['description'],
        b['location'],
        b['eventTypeId'],
      ].any((v) => v != null && '$v'.toLowerCase().contains(q));
    }).toList()..sort(_cmpStart);
  }

  Future<void> _exportCsv() async {
    try {
      Toast.info(context, 'Exporting...');
      final rows = _matching;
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
      // The write marks the cache stale, which reloads this list.
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    } finally {
      if (mounted) setState(() => _acting.remove(uid));
    }
  }

  static String _dayLabel(DateTime d) {
    final now = DateTime.now();
    if (sameDay(d, now)) return 'Today';
    if (sameDay(d, now.add(const Duration(days: 1)))) return 'Tomorrow';
    if (sameDay(d, now.subtract(const Duration(days: 1)))) return 'Yesterday';
    return DateFormat(d.year == now.year ? 'EEEE, d MMM' : 'EEEE, d MMM yyyy')
        .format(d);
  }

  static bool _isPending(Map<String, dynamic> b) {
    final s = '${b['status'] ?? 'pending'}'.toLowerCase();
    return s == 'pending' || s == 'awaiting';
  }

  static int _cmpStart(Map<String, dynamic> a, Map<String, dynamic> b) {
    final sa = bookingStart(a);
    final sb = bookingStart(b);
    // Undated rows sink to the end.
    if (sa == null || sb == null) {
      return (sa == null ? 1 : 0) - (sb == null ? 1 : 0);
    }
    return sa.compareTo(sb);
  }

  void _closeSearch() => setState(() {
    _searching = false;
    _search.clear();
    _status = 'all';
  });

  Widget _card(Map<String, dynamic> b) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: _CallCard(
      booking: b,
      // A call whose time has passed can't be accepted any more.
      asksReply:
          _isPending(b) &&
          !(bookingStart(b)?.isBefore(DateTime.now()) ?? false),
      busy: _acting.contains('${b['uid'] ?? b['id'] ?? ''}'),
      onTap: () => _openDetail(b),
      onAccept: () => _reply(b, 'accepted'),
      onReject: () => _reply(b, 'rejected'),
    ),
  );

  List<Widget> _dayView() {
    final day = [
      for (final b in _bookings)
        if (bookingStart(b) case final start? when sameDay(start, _day)) b,
    ]..sort(_cmpStart);
    final now = DateTime.now();
    final waiting = [
      for (final b in _bookings)
        if (_isPending(b) &&
            !(bookingStart(b)?.isBefore(now) ?? false) &&
            !day.contains(b))
          b,
    ]..sort(_cmpStart);
    final next = [
      for (final b in _bookings)
        if (bookingStart(b) case final start?
            when start.isAfter(now) &&
                !sameDay(start, _day) &&
                !_isPending(b) &&
                '${b['status']}'.toLowerCase() == 'accepted')
          b,
    ]..sort(_cmpStart);

    return [
      AnimatedSize(
        duration: AppMotion.reduce(context) ? Duration.zero : AppMotion.push,
        curve: AppMotion.out,
        alignment: Alignment.topCenter,
        child: _month
            ? _MonthCalendar(
                bookings: _bookings,
                selected: _day,
                onSelect: (d) => setState(() => _day = d),
              )
            : _WeekStrip(
                bookings: _bookings,
                selected: _day,
                onSelect: (d) => setState(() => _day = d),
              ),
      ),
      SectionHead(_dayLabel(_day)),
      const SizedBox(height: 6),
      AnimatedSwitcher(
        duration: AppMotion.reduce(context) ? Duration.zero : AppMotion.slow,
        layoutBuilder: (current, _) => current ?? const SizedBox.shrink(),
        child: Column(
          key: ValueKey('${_day.year}-${_day.month}-${_day.day}'),
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final b in day) _card(b),
            if (day.isEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Text(
                  'No calls this day.',
                  style: TextStyle(color: AppColors.textMuted, fontSize: 16),
                ),
              ),
          ],
        ),
      ),
      if (waiting.isNotEmpty) ...[
        SectionHead('Needs a reply', action: '${waiting.length}'),
        const SizedBox(height: 6),
        for (final b in waiting) _card(b),
      ],
      if (next.isNotEmpty) ...[
        const SectionHead('Coming up'),
        const SizedBox(height: 6),
        for (final b in next.take(5)) _card(b),
      ],
    ];
  }

  /// Search results across every day: coming calls first, then the past.
  List<Widget> _results() {
    final rows = _matching;
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    bool past(Map<String, dynamic> b) =>
        bookingStart(b)?.isBefore(today) ?? true;
    final ordered = [
      ...rows.where((b) => !past(b)),
      ...rows.where(past).toList().reversed,
    ];
    if (ordered.isEmpty) {
      return [
        const SizedBox(height: 60),
        Text(
          'Nothing matches this search.',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.textMuted, fontSize: 16),
        ),
      ];
    }
    final out = <Widget>[];
    String? group;
    for (final b in ordered) {
      final start = bookingStart(b);
      final label = start == null ? 'No date' : _dayLabel(start);
      if (label != group) {
        out
          ..add(SectionHead(label))
          ..add(const SizedBox(height: 6));
        group = label;
      }
      out.add(_card(b));
    }
    return out;
  }

  Widget _searchBar() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      SearchField(
        controller: _search,
        hint: 'Name, email or event',
        autofocus: true,
        onChanged: (_) => setState(() {}),
        onClear: () => setState(_search.clear),
      ),
      const SizedBox(height: 12),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        clipBehavior: Clip.none,
        child: Row(
          children: [
            for (final e in const [
              MapEntry('all', 'All'),
              MapEntry('pending', 'Pending'),
              MapEntry('accepted', 'Accepted'),
              MapEntry('rejected', 'Rejected'),
              MapEntry('cancelled', 'Cancelled'),
            ])
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: AppChip(
                  label: e.value,
                  selected: _status == e.key,
                  onTap: () => setState(() => _status = e.key),
                ),
              ),
          ],
        ),
      ),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final List<Widget> content;
    if (_loading) {
      content = const [_CallsSkeleton()];
    } else if (_error != null) {
      content = [
        SizedBox(
          height: 420,
          child: ErrorStateView(error: _error, onRetry: _load),
        ),
      ];
    } else if (_bookings.isEmpty) {
      content = const [
        SizedBox(
          height: 420,
          child: EmptyState(
            title: 'No calls yet',
            message: 'Calls booked through Cal.com show up here.',
            icon: LucideIcons.calendar,
          ),
        ),
      ];
    } else {
      content = [
        if (_searching) _searchBar(),
        if (_searching && _filtering) ..._results() else ..._dayView(),
      ];
    }

    return UnfocusOnTap(
      child: RefreshIndicator(
        onRefresh: () => _load(silent: true),
        color: AppColors.accent,
        backgroundColor: AppColors.overlay,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            SliverToBoxAdapter(
              child: PageHead(
                title: 'Calls',
                actions: [
                  CircleButton(
                    icon: _searching ? LucideIcons.x : LucideIcons.search,
                    tooltip: _searching ? 'Close search' : 'Search',
                    onPressed: _searching
                        ? _closeSearch
                        : () => setState(() => _searching = true),
                  ),
                  CircleButton(
                    icon: _month
                        ? LucideIcons.calendar_range
                        : LucideIcons.calendar_days,
                    tooltip: _month ? 'Show the week' : 'Show the month',
                    onPressed: () => setState(() => _month = !_month),
                  ),
                  MoreMenu(
                    filled: true,
                    actions: [
                      MenuAction(
                        'Export CSV',
                        LucideIcons.file_down,
                        _exportCsv,
                      ),
                    ],
                  ),
                ],
              ),
            ),
            HubReveal(
              sliver: SliverPadding(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, navSpace),
                sliver: SliverList.list(children: content),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Seven days from Monday; swipe for other weeks. The chosen day is a white
/// pill and a dot marks days with a call.
class _WeekStrip extends StatefulWidget {
  const _WeekStrip({
    required this.bookings,
    required this.selected,
    required this.onSelect,
  });

  final List<Map<String, dynamic>> bookings;
  final DateTime selected;
  final ValueChanged<DateTime> onSelect;

  @override
  State<_WeekStrip> createState() => _WeekStripState();
}

class _WeekStripState extends State<_WeekStrip> {
  // A middle page, so weeks run in both directions.
  static const _middle = 520;
  late final DateTime _monday = _mondayOf(DateTime.now());
  late final _pages = PageController(initialPage: _pageOf(widget.selected));

  static DateTime _mondayOf(DateTime d) =>
      DateTime(d.year, d.month, d.day - (d.weekday - 1));

  int _pageOf(DateTime d) =>
      _middle + (_mondayOf(d).difference(_monday).inHours / 168).round();

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final marked = {
      for (final b in widget.bookings)
        if (bookingStart(b) case final s?) DateTime(s.year, s.month, s.day),
    };
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.4);
    return SizedBox(
      height: 78 * scale,
      child: PageView.builder(
        controller: _pages,
        itemBuilder: (_, page) => Row(
          children: [
            for (var i = 0; i < 7; i++)
              Expanded(
                child: _day(
                  DateTime(
                    _monday.year,
                    _monday.month,
                    _monday.day + (page - _middle) * 7 + i,
                  ),
                  marked,
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _day(DateTime d, Set<DateTime> marked) {
    final on = sameDay(d, widget.selected);
    final today = sameDay(d, DateTime.now());
    final ink = on
        ? AppColors.onAccent
        : today
        ? AppColors.text
        : AppColors.textMuted;
    return Semantics(
      button: true,
      selected: on,
      label:
          '${DateFormat('EEEE d MMMM').format(d)}'
          '${marked.contains(d) ? ', has calls' : ''}',
      excludeSemantics: true,
      child: Pressable(
        onPressed: () {
          Haptic.tap();
          widget.onSelect(d);
        },
        child: AnimatedContainer(
          duration: AppMotion.reduce(context) ? Duration.zero : AppMotion.slow,
          curve: AppMotion.out,
          margin: const EdgeInsets.symmetric(horizontal: 2),
          decoration: BoxDecoration(
            color: on
                ? AppColors.accent
                : AppColors.accent.withValues(alpha: 0),
            borderRadius: AppRadius.pillAll,
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(
                DateFormat('E').format(d).substring(0, 1),
                style: TextStyle(color: ink, fontSize: 12.5, height: 1.2),
              ),
              const SizedBox(height: 4),
              Text(
                '${d.day}',
                style: AppText.tabular(
                  TextStyle(
                    color: on ? AppColors.onAccent : AppColors.text,
                    fontSize: 17,
                    height: 1.2,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
              const SizedBox(height: 5),
              Container(
                width: 5,
                height: 5,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: marked.contains(d)
                      ? (on ? AppColors.onAccent : AppColors.accent)
                      : Colors.transparent,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// One call: big time, who and what, and a reply when it is still open.
class _CallCard extends StatelessWidget {
  const _CallCard({
    required this.booking,
    required this.asksReply,
    required this.busy,
    required this.onTap,
    required this.onAccept,
    required this.onReject,
  });

  final Map<String, dynamic> booking;
  final bool asksReply;
  final bool busy;
  final VoidCallback onTap;
  final VoidCallback onAccept;
  final VoidCallback onReject;

  @override
  Widget build(BuildContext context) {
    final attendee = attendeeOf(booking);
    final name = '${attendee['name'] ?? 'No name'}';
    final start = bookingStart(booking);
    final line = eventLine(booking);
    final status = Status.get(
      Status.bookings,
      '${booking['status'] ?? 'pending'}'.toLowerCase(),
    );
    return Pressable(
      scale: 0.985,
      onPressed: onTap,
      child: Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: BorderRadius.circular(24),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    start == null
                        ? 'No time'
                        : DateFormat('H:mm').format(start),
                    style: AppText.display(
                      TextStyle(
                        color: AppColors.text,
                        fontSize: 32,
                        height: 1.1,
                      ),
                    ),
                  ),
                ),
                StatusBadge(meta: status),
              ],
            ),
            const SizedBox(height: 14),
            Text(
              name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: AppColors.text,
                fontSize: 16,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              [
                // The reply list mixes days, so its cards carry the date.
                if (asksReply && start != null)
                  _BookingsScreenState._dayLabel(start),
                if (line.isEmpty) '${attendee['email'] ?? ''}' else line,
              ].where((t) => t.isNotEmpty).join(', '),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: AppColors.textMuted, fontSize: 13.5),
            ),
            if (asksReply) ...[
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: GhostButton(
                      height: 44,
                      onPressed: busy ? null : onReject,
                      child: const Text('Reject'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: AccentButton(
                      height: 44,
                      busy: busy,
                      onPressed: busy ? null : onAccept,
                      child: const Text('Accept'),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _CallsSkeleton extends StatelessWidget {
  const _CallsSkeleton();

  @override
  Widget build(BuildContext context) => SkeletonLoader(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SkeletonBlock(height: 78, borderRadius: BorderRadius.circular(24)),
        const SizedBox(height: 34),
        const SkeletonBlock(width: 80, height: 17),
        const SizedBox(height: 16),
        for (var i = 0; i < 3; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: SkeletonBlock(
              height: 128,
              borderRadius: BorderRadius.circular(24),
            ),
          ),
      ],
    ),
  );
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
    if (!sameDay(widget.selected, oldWidget.selected) ||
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
      final start = bookingStart(b);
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
                    fontWeight: FontWeight.w500,
                    fontFamily: 'Bricolage',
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
                        fontWeight: FontWeight.w500,
                        fontFamily: 'Bricolage',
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
    final isToday = sameDay(date, now);
    final isSelected = sameDay(date, widget.selected);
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
                        ? FontWeight.w500
                        : FontWeight.w500,
                    fontFeatures: const [FontFeature.tabularFigures()],
                    fontFamily: 'Bricolage',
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
