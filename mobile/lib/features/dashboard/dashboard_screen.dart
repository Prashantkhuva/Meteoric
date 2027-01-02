import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

import '../../core/api_client.dart';
import '../../core/data_cache.dart';
import '../../core/formatters.dart';
import '../../core/notification_state.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/brand_logo.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/rolling_number.dart';
import '../../shared/widgets/skeleton.dart';
import '../bookings/booking_detail_screen.dart';
import '../bookings/bookings_helpers.dart';
import '../clients/client_detail_screen.dart';
import '../home/home_tab.dart';
import '../invoices/invoice_detail_screen.dart';
import '../invoices/invoice_form_screen.dart';
import '../leads/lead_detail_screen.dart';
import '../leads/lead_form_screen.dart';
import '../more/more_screen.dart';
import '../notifications/notifications_screen.dart';
import '../proposals/proposal_form_screen.dart';
import '../search/global_search_screen.dart';
import 'home_charts.dart';

/// Opens a page; [from] is the card on screen it grows out of.
typedef OpenPage = void Function(WidgetBuilder builder, {Rect? from});

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  Map<String, dynamic>? _data;
  List<Map<String, dynamic>> _followUps = const [];
  List<Map<String, dynamic>> _needsMove = const [];
  List<Map<String, dynamic>> _calls = const [];
  late final StreamSubscription<String> _changes;
  Object? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
    // A change saved anywhere in the app refreshes the numbers here.
    _changes = DataCache.instance.changes.listen((prefix) {
      if (prefix == 'overview') _load(silent: true);
    });
    NotificationState.instance.addListener(_onNotifChange);
  }

  @override
  void dispose() {
    _changes.cancel();
    NotificationState.instance.removeListener(_onNotifChange);
    super.dispose();
  }

  void _onNotifChange() {
    if (mounted) setState(() {});
  }

  /// [silent] keeps the current content on screen while refreshing — used
  /// for pull-to-refresh and after returning from a detail screen.
  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    // First load shows last session's copy at once and refreshes behind it.
    void Function(Map<String, dynamic>)? revalidate(
      void Function(Map<String, dynamic>) apply,
    ) => silent
        ? null
        : (fresh) {
            if (mounted) setState(() => apply(fresh));
          };
    try {
      final results = await Future.wait([
        DataCache.instance
            .getOrFetch(
              key: 'overview',
              fetch: ApiClient.instance.overview,
              ttl: const Duration(minutes: 3),
              onRevalidated: revalidate((fresh) => _data = fresh),
            )
            .then((r) => r.$1),
        DataCache.instance
            .getOrFetch(
              key: 'home_followups',
              fetch: () async => {'rows': await _fetchFollowUps()},
              ttl: const Duration(minutes: 3),
              onRevalidated: revalidate((f) => _followUps = _rows(f)),
            )
            .then((r) => r.$1),
        // Extra card: a failure here must not take the dashboard down.
        DataCache.instance
            .getOrFetch(
              key: 'needs_move',
              fetch: () async {
                try {
                  return await ApiClient.instance.needsMove();
                } catch (_) {
                  return <String, dynamic>{'items': []};
                }
              },
              ttl: const Duration(minutes: 3),
              onRevalidated: revalidate((f) => _needsMove = _rows(f, 'items')),
            )
            .then((r) => r.$1),
        // Today's calls come from Cal.com: without them the rest still shows.
        DataCache.instance
            .getOrFetch(
              key: 'bookings',
              fetch: ApiClient.instance.bookingsList,
              ttl: const Duration(minutes: 3),
              onRevalidated: revalidate((f) => _calls = _rows(f, 'bookings')),
            )
            .then((r) => r.$1)
            .catchError((_) => <String, dynamic>{}),
      ]);
      if (mounted) {
        setState(() {
          _data = results[0] as Map<String, dynamic>;
          _followUps = _rows(results[1]);
          _needsMove = _rows(results[2], 'items');
          _calls = _rows(results[3], 'bookings');
          _error = null;
          _loading = false;
        });
      }
    } catch (err) {
      // A failed refresh keeps the numbers that are already on screen.
      if (!mounted) return;
      setState(() => _error = err);
      if (silent) Toast.error(context, '$err');
    } finally {
      if (mounted && !silent) setState(() => _loading = false);
    }
  }

  static List<Map<String, dynamic>> _rows(
    Map<String, dynamic>? m, [
    String key = 'rows',
  ]) => [
    for (final r in (m?[key] as List?) ?? const [])
      (r as Map).cast<String, dynamic>(),
  ];

  /// Follow-ups due today or earlier, read straight from Supabase (RLS lets
  /// any authenticated admin read leads). Same filter as the reminder cron in
  /// src/lib/follow-up-reminders.ts. A failure only hides the Today rows.
  Future<List<Map<String, dynamic>>> _fetchFollowUps() async {
    try {
      final todayIst = DateTime.now()
          .toUtc()
          .add(const Duration(hours: 5, minutes: 30))
          .toIso8601String()
          .substring(0, 10);
      final rows = await AuthService.instance
          .from('leads')
          .select()
          .lte('follow_up_at', todayIst)
          .not('status', 'in', '(completed,lost)')
          .or(
            'follow_up_status.is.null,follow_up_status.not.in.(completed,skipped)',
          )
          .order('follow_up_at')
          .limit(5);
      return List<Map<String, dynamic>>.from(rows);
    } catch (e) {
      debugPrint('Dashboard follow-ups: $e');
      return const [];
    }
  }

  /// Writes refresh Home through [DataCache.changes], so coming back from a
  /// page needs no reload. [from] is the coloured card the page grows out of.
  void _open(WidgetBuilder builder, {Rect? from}) =>
      Navigator.of(context)
          .push(AppMotion.bloomPage<Object?>(Builder(builder: builder), from));

  @override
  Widget build(BuildContext context) {
    if (_loading) return const SkeletonDashboard();
    if (_error != null && _data == null) {
      return ErrorStateView(error: _error, onRetry: _load);
    }
    return RefreshIndicator(
      onRefresh: () => _load(silent: true),
      color: AppColors.accent,
      backgroundColor: AppColors.overlay,
      child: DashboardContent(
        data: _data!,
        followUps: _followUps,
        needsMove: _needsMove,
        calls: _calls,
        unread: NotificationState.instance.unread,
        profileName: AuthService.user?.userMetadata?['full_name'] as String?,
        onOpen: _open,
        onAccount: () => _open((_) => const MoreScreen()),
        onSearch: () => _open((_) => const GlobalSearchScreen()),
        onNotifications: () => _open((_) => const NotificationsScreen()),
      ),
    );
  }
}

/// Everything below the loading/error switch. Public so widget tests can pump
/// it with a fixture.
class DashboardContent extends StatelessWidget {
  const DashboardContent({
    super.key,
    required this.data,
    required this.followUps,
    required this.onOpen,
    this.needsMove = const [],
    this.calls = const [],
    this.unread = 0,
    this.profileName,
    this.onAccount,
    this.onSearch,
    this.onNotifications,
    this.now,
  });

  final Map<String, dynamic> data;
  final List<Map<String, dynamic>> followUps;

  /// Open journey steps across clients ({client_id, client_name, project, label, turn}).
  final List<Map<String, dynamic>> needsMove;

  /// Cal.com bookings; only today's are shown.
  final List<Map<String, dynamic>> calls;
  final int unread;
  final String? profileName;
  final OpenPage onOpen;
  final VoidCallback? onAccount;
  final VoidCallback? onSearch;
  final VoidCallback? onNotifications;
  final DateTime? now;

  static List<Map<String, dynamic>> _maps(dynamic raw) =>
      ((raw as List?) ?? const [])
          .map((e) => (e as Map).cast<String, dynamic>())
          .toList();

  @override
  Widget build(BuildContext context) {
    final stats = (data['stats'] as Map?)?.cast<String, dynamic>() ?? const {};
    final today = now ?? DateTime.now();

    // Home reads in INR. The API sends INR totals; when they are null
    // (FX rate unavailable, or an older API) fall back to the USD totals.
    final inr = stats['totalRevenueInr'] != null;
    final currency = inr ? 'INR' : 'USD';
    final monthly = _maps(stats['monthlyRevenue']);
    final overdue = _maps(stats['overdueInvoices']);
    final late =
        (stats['overdueTotalInr'] as num?)?.toDouble() ??
        overdue.fold<double>(
          0,
          (s, i) => s + ((i['total'] as num?)?.toDouble() ?? 0),
        );
    // The API's outstanding total counts late invoices too.
    final outstanding =
        (stats[inr ? 'totalOutstandingInr' : 'totalOutstanding'] as num?)
            ?.toDouble() ??
        0;
    final isNew =
        ((stats['totalLeads'] as num?) ?? 0) == 0 &&
        ((stats['totalClients'] as num?) ?? 0) == 0;
    final mine = needsMove.where((m) => m['turn'] == 'you').toList();

    final sections = <Widget>[
      _Header(
        date: DateFormat('EEEE, d MMM').format(today),
        greeting: _greeting(today, profileName),
        unread: unread,
        onAccount: onAccount,
        onSearch: onSearch,
        onNotifications: onNotifications,
      ),
      _Collected(
        periods:
            _periods(stats['revenuePeriods'], inr) ??
            {
              'month': (
                paid: monthly.isEmpty
                    ? 0
                    : (monthly.last[inr ? 'paidInr' : 'paid'] as num?)
                              ?.toDouble() ??
                          0,
                change: (stats['revenueMomChange'] as num?)?.toDouble(),
              ),
            },
        payments: _payments(stats['payments'], inr),
        due: math.max(0, outstanding - late),
        late: late,
        currency: currency,
        now: today,
      ),
      if (mine.isNotEmpty)
        _YourMove(
          mine: mine,
          waiting: needsMove.length - mine.length,
          onOpen: onOpen,
        ),
      if (isNew) _GetStarted(onOpen: onOpen),
      _Today(
        calls: [
          for (final b in calls)
            if (bookingStart(b) case final start?
                when sameDay(start, today) &&
                    !const {
                      'rejected',
                      'cancelled',
                    }.contains('${b['status']}'.toLowerCase()))
              b,
        ]..sort((a, b) => bookingStart(a)!.compareTo(bookingStart(b)!)),
        followUps: followUps,
        overdue: overdue,
        now: today,
        onOpen: onOpen,
      ),
      if (((stats['totalLeads'] as num?) ?? 0) > 0)
        _Pipeline(stats: stats, total: (stats['totalLeads'] as num).toInt()),
      _Latest(
        leads: _maps(stats['recentLeads']),
        clients: _maps(stats['recentClients']),
        invoices: _maps(stats['recentInvoices']),
        onOpen: onOpen,
      ),
    ];

    return ListView(
      padding: const EdgeInsets.fromLTRB(0, 8, 0, navSpace),
      children: [
        for (final (i, section) in sections.indexed)
          EntranceFade(index: i, child: section),
      ],
    );
  }

  /// "Good evening, Prashant" when a profile name is set, else just the
  /// salutation (the email local-part read as a name looked broken).
  static String _greeting(DateTime now, String? fullName) {
    final h = now.hour;
    final part = h < 12
        ? 'Good morning'
        : h < 17
        ? 'Good afternoon'
        : 'Good evening';
    final first = fullName?.trim().split(RegExp(r'\s+')).first ?? '';
    return first.isEmpty ? part : '$part, $first';
  }
}

const _side = EdgeInsets.symmetric(horizontal: 20);

TextStyle get _soft => TextStyle(color: AppColors.textMuted, fontSize: 13.5);

/// Round 42 px lead of a row: an icon or a few characters.
class RowGlyph extends StatelessWidget {
  const RowGlyph({super.key, this.icon, this.text, this.color});

  final IconData? icon;
  final String? text;
  final Color? color;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: 42,
      height: 42,
      padding: const EdgeInsets.all(4),
      alignment: Alignment.center,
      decoration: BoxDecoration(color: AppColors.card, shape: BoxShape.circle),
      child: icon != null
          ? Icon(icon, size: 19, color: color ?? AppColors.text)
          : FittedBox(
              child: Text(
                text!,
                style: AppText.tabular(
                  TextStyle(
                    color: color ?? AppColors.text,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ),
    ),
  );
}

class _Header extends StatelessWidget {
  const _Header({
    required this.date,
    required this.greeting,
    required this.unread,
    required this.onAccount,
    required this.onSearch,
    required this.onNotifications,
  });

  final String date;
  final String greeting;
  final int unread;
  final VoidCallback? onAccount;
  final VoidCallback? onSearch;
  final VoidCallback? onNotifications;

  @override
  Widget build(BuildContext context) => Padding(
    padding: _side,
    child: Row(
      children: [
        Semantics(
          button: true,
          label: 'Menu and account',
          excludeSemantics: true,
          child: Pressable(
            scale: 0.92,
            onPressed: onAccount,
            child: Container(
              width: 44,
              height: 44,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: AppColors.accent,
                shape: BoxShape.circle,
              ),
              child: CrestMark(size: 25, color: AppColors.onAccent),
            ),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                date,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: _soft,
              ),
              Text(
                greeting,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 16,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        CircleButton(
          icon: LucideIcons.search,
          tooltip: 'Search',
          onPressed: onSearch,
        ),
        const SizedBox(width: 6),
        CircleButton(
          icon: LucideIcons.bell,
          tooltip: unread > 0
              ? 'Notifications, $unread unread'
              : 'Notifications',
          dot: unread > 0,
          onPressed: onNotifications,
        ),
      ],
    ),
  );
}

typedef _PeriodTotal = ({double paid, num? change});

/// The API's period totals, or null when it is an older API without them.
Map<String, _PeriodTotal>? _periods(Object? raw, bool inr) {
  if (raw is! Map) return null;
  final out = <String, _PeriodTotal>{};
  for (final key in const ['month', 'year']) {
    final p = raw[key];
    if (p is! Map) return null;
    final paid = (p[inr ? 'paidInr' : 'paid'] as num?)?.toDouble() ?? 0;
    final prev = (p[inr ? 'prevInr' : 'prev'] as num?)?.toDouble() ?? 0;
    out[key] = (
      paid: paid,
      change: prev > 0 ? (paid - prev) / prev * 100 : null,
    );
  }
  return out;
}

typedef _Payment = ({DateTime at, double amount});

/// Every payment, or null when it is an older API without them.
List<_Payment>? _payments(Object? raw, bool inr) => raw is! List
    ? null
    : [
        for (final p in raw.cast<Map>())
          if (DateTime.tryParse('${p['at']}') case final at?)
            (
              at: at.toLocal(),
              amount: (p[inr ? 'paidInr' : 'paid'] as num?)?.toDouble() ?? 0,
            ),
      ];

/// Money in: the arc, the period switch and what is still to come.
class _Collected extends StatefulWidget {
  const _Collected({
    required this.periods,
    required this.payments,
    required this.due,
    required this.late,
    required this.currency,
    required this.now,
  });

  final Map<String, _PeriodTotal> periods;

  /// For dates the user picks; null hides that choice.
  final List<_Payment>? payments;
  final double due;
  final double late;
  final String currency;
  final DateTime now;

  @override
  State<_Collected> createState() => _CollectedState();
}

/// Ready-made dates for Custom. Pops the range, or a null range for the calendar.
class _RangeSheet extends StatelessWidget {
  const _RangeSheet({required this.ranges, required this.selected});

  final Map<String, DateTimeRange> ranges;
  final DateTimeRange? selected;

  @override
  Widget build(BuildContext context) {
    final day = DateFormat('d MMM y');
    final own = selected != null && !ranges.containsValue(selected);
    // The row's own selected fill is the colour of the sheet.
    final tick = Icon(LucideIcons.check, size: 18, color: AppColors.text);
    return SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SheetGrabber(),
            ListGroup(
              children: [
                for (final MapEntry(key: name, value: r) in ranges.entries)
                  ListRow(
                    title: name,
                    subtitle: '${day.format(r.start)} to ${day.format(r.end)}',
                    selected: r == selected,
                    trailing: r == selected ? tick : null,
                    onTap: () => Navigator.pop(context, (range: r)),
                  ),
                ListRow(
                  title: 'Choose dates',
                  subtitle: 'Pick any days from the calendar',
                  selected: own,
                  trailing: own ? tick : null,
                  onTap: () =>
                      Navigator.pop(context, (range: null as DateTimeRange?)),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _CollectedState extends State<_Collected> {
  String _period = 'month';

  /// Picked days, both included. Used when [_period] is 'custom'.
  DateTimeRange? _range;

  /// Shortcuts first, or any dates from the calendar.
  Future<void> _pickRange() async {
    final now = widget.now;
    final today = DateTime(now.year, now.month, now.day);
    DateTime monthsBack(int n) {
      final start = DateTime(now.year, now.month - n, now.day + 1);
      // 31 May less 3 months is 1 Mar, not 4 Mar.
      final next = DateTime(now.year, now.month - n + 1);
      return start.isAfter(next) ? next : start;
    }

    final choice = await showAppSheet<({DateTimeRange? range})>(
      context: context,
      builder: (_) => _RangeSheet(
        selected: _period == 'custom' ? _range : null,
        ranges: {
          'Last month': DateTimeRange(
            start: DateTime(now.year, now.month - 1),
            end: DateTime(now.year, now.month, 0),
          ),
          'Last 3 months': DateTimeRange(start: monthsBack(3), end: today),
          'Last 6 months': DateTimeRange(start: monthsBack(6), end: today),
          'Last 365 days': DateTimeRange(
            start: DateTime(now.year, now.month, now.day - 364),
            end: today,
          ),
        },
      ),
    );
    if (choice == null || !mounted) return;
    final picked = choice.range ?? await _pickDates(today);
    if (picked == null || !mounted) return;
    setState(() {
      _range = picked;
      _period = 'custom';
    });
  }

  Future<DateTimeRange?> _pickDates(DateTime today) => showDateRangePicker(
    context: context,
    // Starts on the last 30 days, so the picker never opens on an empty month.
    initialDateRange:
        _range ??
        DateTimeRange(
          start: DateTime(today.year, today.month, today.day - 29),
          end: today,
        ),
    currentDate: today,
    firstDate: DateTime(2024),
    lastDate: today,
    helpText: 'Money collected between',
    saveText: 'Show',
  );

  /// Money in on [days] days from [first].
  double _paid(DateTime first, int days) {
    final end = DateTime(first.year, first.month, first.day + days);
    return [
      for (final p in widget.payments ?? const <_Payment>[])
        if (!p.at.isBefore(first) && p.at.isBefore(end)) p.amount,
    ].fold(0, (a, b) => a + b);
  }

  /// The picked days against as many days just before them.
  (_PeriodTotal, String label, String before) _custom(DateTimeRange r) {
    final s = r.start, e = r.end;
    // UTC, so a clock change cannot shorten a day.
    final days =
        DateTime.utc(
          e.year,
          e.month,
          e.day,
        ).difference(DateTime.utc(s.year, s.month, s.day)).inDays +
        1;
    final paid = _paid(s, days);
    final prev = _paid(DateTime(s.year, s.month, s.day - days), days);
    String day(DateTime d) => DateFormat(
      s.year == widget.now.year && e.year == widget.now.year
          ? 'd MMM'
          : 'd MMM y',
    ).format(d);
    return (
      (paid: paid, change: prev > 0 ? (paid - prev) / prev * 100 : null),
      days == 1 ? 'collected on ${day(s)}' : '${day(s)} to ${day(e)}',
      days == 1 ? 'the day before' : 'the $days days before',
    );
  }

  @override
  Widget build(BuildContext context) {
    final now = widget.now;
    String month(DateTime d) => DateFormat('MMMM').format(d);
    final (total, label, before) = switch (_period) {
      'custom' => _custom(_range!),
      'year' => (
        widget.periods['year']!,
        'collected in ${now.year}',
        '${now.year - 1}',
      ),
      _ => (
        widget.periods['month']!,
        'collected in ${month(now)}',
        month(DateTime(now.year, now.month - 1)),
      ),
    };
    final change = total.change?.round();
    String money(num v) => Fmt.money(v, currency: widget.currency);

    Widget side(String label, double value, Color color) => Expanded(
      child: Semantics(
        button: true,
        label: '$label ${money(value)}. Open invoices',
        excludeSemantics: true,
        child: Pressable(
          onPressed: () {
            moneySegment.value = 0;
            homeTab.value = 3;
          },
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: _soft.copyWith(color: color)),
              const SizedBox(height: 2),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: RollingNumber(
                  money(value),
                  style: AppText.display(
                    TextStyle(color: AppColors.text, fontSize: 23),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
      child: Column(
        children: [
          MoneyArc(
            paid: total.paid,
            due: widget.due,
            late: widget.late,
            format: money,
            label: label,
            note: change == null
                ? ''
                : change == 0
                ? 'Same as $before'
                : '${change.abs()}% ${change < 0 ? 'less' : 'more'} than $before',
            good: (change ?? 0) > 0,
          ),
          if (widget.periods.length > 1) ...[
            const SizedBox(height: 18),
            SegmentedPicker(
              options: [
                const MapEntry('month', 'Month'),
                const MapEntry('year', 'Year'),
                if (widget.payments != null) const MapEntry('custom', 'Custom'),
              ],
              value: _period,
              onChanged: (p) =>
                  p == 'custom' ? _pickRange() : setState(() => _period = p),
              // Tap Custom again to change the dates.
              onReselect: _period == 'custom' ? _pickRange : null,
            ),
          ],
          const SizedBox(height: 20),
          IntrinsicHeight(
            child: Row(
              children: [
                side('Due', widget.due, AppColors.textMuted),
                VerticalDivider(width: 41, color: AppColors.border),
                side(
                  'Late',
                  widget.late,
                  widget.late > 0 ? AppColors.red : AppColors.textMuted,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Clients waiting on us, as cards in their own colours.
class _YourMove extends StatelessWidget {
  const _YourMove({
    required this.mine,
    required this.waiting,
    required this.onOpen,
  });

  final List<Map<String, dynamic>> mine;
  final int waiting;
  final OpenPage onOpen;

  @override
  Widget build(BuildContext context) {
    final clients = {for (final m in mine) m['client_id']}.length;
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Padding(
          padding: _side,
          child: SectionHead(
            'Your move',
            padding: EdgeInsets.fromLTRB(0, 34, 0, 2),
          ),
        ),
        Padding(
          padding: _side,
          child: Text(
            [
              clients == 1
                  ? '1 client is waiting on you'
                  : '$clients clients are waiting on you',
              if (waiting > 0) '$waiting waiting on clients',
            ].join(', '),
            style: _soft,
          ),
        ),
        const SizedBox(height: 14),
        SizedBox(
          height: 172 * scale,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: _side,
            itemCount: mine.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (_, i) => _MoveCard(item: mine[i], onOpen: onOpen),
          ),
        ),
      ],
    );
  }
}

class _MoveCard extends StatelessWidget {
  const _MoveCard({required this.item, required this.onOpen});

  final Map<String, dynamic> item;
  final OpenPage onOpen;

  @override
  Widget build(BuildContext context) {
    final name = '${item['client_name']}';
    final project = '${item['project'] ?? ''}';
    final colour = ClientColor.of(item['client_id'] ?? name);
    final who = project.isEmpty || project == name ? name : '$name, $project';
    return Semantics(
      button: true,
      label: '$who. ${item['label']}',
      excludeSemantics: true,
      child: Pressable(
        onPressed: () {
          final box = context.findRenderObject()! as RenderBox;
          onOpen(
            (_) => ClientDetailScreen(
              client: {'id': item['client_id'], 'name': item['client_name']},
            ),
            from: box.localToGlobal(Offset.zero) & box.size,
          );
        },
        child: Container(
          width: 252,
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: colour.fill,
            borderRadius: BorderRadius.circular(26),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      who,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: colour.ink,
                        fontSize: 13.5,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Icon(LucideIcons.arrow_up_right, size: 21, color: colour.ink),
                ],
              ),
              Expanded(
                child: Align(
                  alignment: Alignment.bottomLeft,
                  child: Text(
                    '${item['label']}',
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.display(
                      TextStyle(color: colour.ink, fontSize: 22, height: 1.12),
                      tabular: false,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Today extends StatelessWidget {
  const _Today({
    required this.calls,
    required this.followUps,
    required this.overdue,
    required this.now,
    required this.onOpen,
  });

  final List<Map<String, dynamic>> calls;
  final List<Map<String, dynamic>> followUps;
  final List<Map<String, dynamic>> overdue;
  final DateTime now;
  final OpenPage onOpen;

  static String _dueText(Map<String, dynamic> lead, DateTime now) {
    final date = DateTime.tryParse('${lead['follow_up_at']}');
    final time = lead['follow_up_time'] as String?;
    final isToday =
        date != null &&
        date.year == now.year &&
        date.month == now.month &&
        date.day == now.day;
    String? t;
    if (time != null && time.length >= 5) {
      final hm = time.substring(0, 5).split(':');
      final h = int.tryParse(hm[0]) ?? 0;
      t = '${h % 12 == 0 ? 12 : h % 12}:${hm[1]} ${h >= 12 ? 'PM' : 'AM'}';
    }
    if (isToday) return t == null ? 'due today' : 'due $t';
    final d = date == null ? '' : DateFormat('d MMM').format(date);
    return 'was due $d';
  }

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[
      for (final b in calls)
        ListRow(
          leading: RowGlyph(text: DateFormat('H:mm').format(bookingStart(b)!)),
          title: 'Call with ${attendeeOf(b)['name'] ?? 'a guest'}',
          subtitle: [
            eventLine(b),
            if ('${b['status']}'.toLowerCase() == 'pending') 'needs a reply',
          ].where((t) => t.isNotEmpty).join(', '),
          chevron: true,
          onTap: () => onOpen((_) => BookingDetailScreen(booking: b)),
        ),
      for (final l in followUps)
        ListRow(
          leading: const RowGlyph(icon: LucideIcons.phone),
          title: 'Follow up with ${l['name'] ?? 'a lead'}',
          subtitle: [
            if ('${l['company'] ?? ''}'.isNotEmpty) '${l['company']}',
            _dueText(l, now),
          ].join(', '),
          chevron: true,
          onTap: () => onOpen((_) => LeadDetailScreen(lead: l)),
        ),
      for (final inv in overdue.take(3))
        ListRow(
          leading: RowGlyph(icon: LucideIcons.receipt, color: AppColors.red),
          title: inv['client'] is Map
              ? '${(inv['client'] as Map)['name']} is late to pay'
              : '${inv['invoice_number'] ?? 'Invoice'} is late',
          subtitle: [
            '${inv['invoice_number'] ?? 'Invoice'}',
            Fmt.moneyWithCurrency(
              (inv['total'] as num?)?.toDouble(),
              inv['currency'] as String?,
            ),
          ].join(', '),
          chevron: true,
          onTap: () => onOpen((_) => InvoiceDetailScreen(invoice: inv)),
        ),
    ];

    return Padding(
      padding: _side,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SectionHead('Today'),
          if (rows.isEmpty)
            ListRow(
              leading: RowGlyph(
                icon: LucideIcons.check,
                color: AppColors.emerald,
              ),
              title: 'All clear',
              subtitle: 'No calls, follow-ups or late invoices.',
            )
          else
            ListGroup(children: rows),
        ],
      ),
    );
  }
}

class _Pipeline extends StatelessWidget {
  const _Pipeline({required this.stats, required this.total});

  final Map<String, dynamic> stats;
  final int total;

  static void _openLeads(String? stage) {
    leadStage.value = stage;
    leadsSegment.value = 0;
    homeTab.value = 1;
  }

  @override
  Widget build(BuildContext context) {
    int n(String key) => (stats['${key}Leads'] as num?)?.toInt() ?? 0;
    return Padding(
      padding: _side,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SectionHead(
            'Lead pipeline',
            action: 'See all $total',
            onAction: () => _openLeads(null),
          ),
          const SizedBox(height: 14),
          PipelineDomes(
            stages: [
              ('Inquiry', n('inquiry'), () => _openLeads('inquiry')),
              ('Discovery', n('discovery'), () => _openLeads('discovery')),
              ('Proposal', n('proposal'), () => _openLeads('proposal')),
              ('In progress', n('inProgress'), () => _openLeads('in_progress')),
            ],
          ),
        ],
      ),
    );
  }
}

class _GetStarted extends StatelessWidget {
  const _GetStarted({required this.onOpen});

  final OpenPage onOpen;

  @override
  Widget build(BuildContext context) {
    final steps = <(String, String, Widget Function())>[
      (
        'Add your first lead',
        'Someone who asked about a website',
        () => const LeadFormScreen(),
      ),
      (
        'Send a proposal',
        'Scope, price and timeline in one link',
        () => const ProposalFormScreen(),
      ),
      (
        'Create an invoice',
        'Bill a client and share a pay link',
        () => const InvoiceFormScreen(),
      ),
    ];
    return Padding(
      padding: _side,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SectionHead('Get started'),
          ListGroup(
            children: [
              for (final (i, st) in steps.indexed)
                ListRow(
                  leading: RowGlyph(text: '${i + 1}'),
                  chevron: true,
                  title: st.$1,
                  subtitle: st.$2,
                  onTap: () => onOpen((_) => st.$3()),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Latest extends StatelessWidget {
  const _Latest({
    required this.leads,
    required this.clients,
    required this.invoices,
    required this.onOpen,
  });

  final List<Map<String, dynamic>> leads;
  final List<Map<String, dynamic>> clients;
  final List<Map<String, dynamic>> invoices;
  final OpenPage onOpen;

  @override
  Widget build(BuildContext context) {
    final items =
        <(String, Map<String, dynamic>)>[
          for (final l in leads) ('lead', l),
          for (final c in clients) ('client', c),
          for (final i in invoices) ('invoice', i),
        ]..sort(
          (a, b) => '${b.$2['created_at']}'.compareTo('${a.$2['created_at']}'),
        );
    if (items.isEmpty) return const SizedBox.shrink();

    Widget row((String, Map<String, dynamic>) e) {
      final m = e.$2;
      final ago = Fmt.timeAgo(m['created_at'] as String?);
      final name = '${m['name'] ?? 'No name'}';
      switch (e.$1) {
        case 'invoice':
          final client = m['client'] is Map
              ? '${(m['client'] as Map)['name']}'
              : '';
          final number = '${m['invoice_number'] ?? 'Invoice'}';
          final total = Fmt.moneyWithCurrency(
            (m['total'] as num?)?.toDouble(),
            m['currency'] as String?,
          );
          final paid = m['status'] == 'paid';
          return ListRow(
            leading: ClientSwatch(id: m['client_id'], name: client),
            title: client.isEmpty
                ? number
                : paid
                ? '$client paid $total'
                : '$client, $total',
            subtitle: '$number, $ago',
            onTap: () => onOpen((_) => InvoiceDetailScreen(invoice: m)),
          );
        case 'client':
          return ListRow(
            leading: ClientSwatch(id: m['id'], name: name),
            title: name,
            subtitle: 'New client, $ago',
            onTap: () => onOpen((_) => ClientDetailScreen(client: m)),
          );
        default:
          return ListRow(
            leading: Avatar(name),
            title: name,
            subtitle: [
              'New lead',
              if ('${m['company'] ?? ''}'.isNotEmpty) '${m['company']}',
              ago,
            ].join(', '),
            onTap: () => onOpen((_) => LeadDetailScreen(lead: m)),
          );
      }
    }

    return Padding(
      padding: _side,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SectionHead('Latest'),
          ListGroup(children: [for (final e in items.take(6)) row(e)]),
        ],
      ),
    );
  }
}
