import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/data_cache.dart';
import '../../core/formatters.dart';
import '../../core/notification_state.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/rolling_number.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/common.dart' show showAppSheet;
import '../../shared/widgets/filter_bar.dart' show SheetGrabber;
import '../../shared/widgets/list_kit.dart' show ListGroup, ListRow, IconTile;
import '../clients/client_detail_screen.dart';
import '../clients/client_form_screen.dart';
import '../email/compose_email_screen.dart';
import '../projects/project_form_screen.dart';
import '../home/home_tab.dart';
import '../invoices/invoice_detail_screen.dart';
import '../invoices/invoice_form_screen.dart';
import '../lead_search/lead_search_screen.dart';
import '../leads/lead_detail_screen.dart';
import '../leads/lead_form_screen.dart';
import '../notifications/notifications_screen.dart';
import '../proposals/proposal_form_screen.dart';
import '../search/global_search_screen.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  Map<String, dynamic>? _data;
  List<Map<String, dynamic>> _followUps = const [];
  List<Map<String, dynamic>> _needsMove = const [];
  bool _canSearchLeads = false;
  Object? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
    _loadRole();
    NotificationState.instance.addListener(_onNotifChange);
  }

  @override
  void dispose() {
    NotificationState.instance.removeListener(_onNotifChange);
    super.dispose();
  }

  void _onNotifChange() {
    if (mounted) setState(() {});
  }

  Future<void> _loadRole() async {
    final role = await AuthService.myRole;
    if (mounted) {
      setState(
        () => _canSearchLeads = const {
          'admin',
          'superadmin',
        }.contains(role?['role']),
      );
    }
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
      ]);
      if (mounted) {
        setState(() {
          _data = results[0] as Map<String, dynamic>;
          _followUps = _rows(results[1]);
          _needsMove = _rows(results[2], 'items');
          _error = null;
          _loading = false;
        });
      }
    } catch (err) {
      if (mounted) setState(() => _error = err);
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

  Future<void> _open(WidgetBuilder builder) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: builder));
    _load(silent: true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: _loading
            ? const SkeletonDashboard()
            : _error != null
            ? ErrorStateView(error: _error, onRetry: _load)
            : RefreshIndicator(
                onRefresh: () => _load(silent: true),
                color: AppColors.accent,
                backgroundColor: AppColors.card,
                child: DashboardContent(
                  data: _data!,
                  followUps: _followUps,
                  needsMove: _needsMove,
                  canSearchLeads: _canSearchLeads,
                  unread: NotificationState.instance.unread,
                  profileName:
                      AuthService.user?.userMetadata?['full_name'] as String?,
                  onOpen: _open,
                  onSearch: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const GlobalSearchScreen(),
                    ),
                  ),
                  onNotifications: () async {
                    await Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => const NotificationsScreen(),
                      ),
                    );
                  },
                ),
              ),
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
    this.canSearchLeads = false,
    this.unread = 0,
    this.profileName,
    this.onSearch,
    this.onNotifications,
    this.now,
  });

  final Map<String, dynamic> data;
  final List<Map<String, dynamic>> followUps;

  /// Open journey steps across clients ({client_id, client_name, project, label, turn}).
  final List<Map<String, dynamic>> needsMove;
  final bool canSearchLeads;
  final int unread;
  final String? profileName;
  final void Function(WidgetBuilder) onOpen;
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

    // Dashboard reads in INR. The API sends INR totals; when they are null
    // (FX rate unavailable, or an older API) fall back to the USD totals.
    final inr = stats['totalRevenueInr'] != null;
    final currency = inr ? 'INR' : 'USD';
    final monthlyRevenue = _maps(stats['monthlyRevenue'])
        .map(
          (m) => inr
              ? {...m, 'paid': m['paidInr'], 'outstanding': m['outstandingInr']}
              : m,
        )
        .toList();
    final monthlyLeads = _maps(stats['monthlyLeadData']);
    final overdue = _maps(stats['overdueInvoices']);
    final overdueTotal =
        (stats['overdueTotalInr'] as num?)?.toDouble() ??
        overdue.fold<double>(
          0,
          (s, i) => s + ((i['total'] as num?)?.toDouble() ?? 0),
        );

    final sections = <Widget>[
      _Header(
        date: DateFormat('EEEE, d MMM').format(today),
        greeting: _greeting(today, profileName),
        unread: unread,
        onSearch: onSearch,
        onNotifications: onNotifications,
      ),
      _HeroCard(
        collected: monthlyRevenue.isEmpty
            ? 0
            : (monthlyRevenue.last['paid'] as num?)?.toDouble() ?? 0,
        series: [
          for (final m in monthlyRevenue) (m['paid'] as num?)?.toDouble() ?? 0,
        ],
        mom: stats['revenueMomChange'] as num?,
        outstanding:
            (stats[inr ? 'totalOutstandingInr' : 'totalOutstanding'] as num?)
                ?.toDouble() ??
            0,
        overdue: overdueTotal,
        won: monthlyLeads.isEmpty
            ? 0
            : (monthlyLeads.last['won'] as num?)?.toInt() ?? 0,
        currency: currency,
        periods: _periods(stats['revenuePeriods'], inr),
      ),
      _QuickActions(
        actions: [
          (LucideIcons.user_plus, 'Lead', () => const LeadFormScreen()),
          (LucideIcons.file_plus, 'Proposal', () => const ProposalFormScreen()),
          (LucideIcons.receipt, 'Invoice', () => const InvoiceFormScreen()),
        ],
        onMore: (context) => _showCreateSheet(context, canSearchLeads, onOpen),
        onOpen: onOpen,
      ),
      _TodaySection(
        followUps: followUps,
        overdue: overdue,
        overdueCurrency: currency,
        onOpen: onOpen,
      ),
      if (needsMove.any((m) => m['turn'] == 'you'))
        _NeedsMoveSection(items: needsMove, onOpen: onOpen),
      if (((stats['totalLeads'] as num?) ?? 0) == 0 &&
          ((stats['totalClients'] as num?) ?? 0) == 0)
        _GetStarted(onOpen: onOpen),
      _KpiRow(
        tiles: [
          (
            'Leads',
            (stats['totalLeads'] as num?)?.toInt() ?? 0,
            _momText(stats['leadsMomChange'] as num?),
          ),
          (
            'Clients',
            (stats['totalClients'] as num?)?.toInt() ?? 0,
            _deltaText(stats['clientsMom'] as num?),
          ),
          (
            'Projects',
            (stats['totalProjects'] as num?)?.toInt() ?? 0,
            '${(stats['activeProjects'] as num?)?.toInt() ?? 0} active',
          ),
        ],
      ),
      if (((stats['totalLeads'] as num?) ?? 0) > 0)
        _PipelineCard(
          stats: stats,
          conversionRate: '${data['conversionRate'] ?? 0}',
        ),
      _ActivityFeed(
        leads: _maps(stats['recentLeads']),
        clients: _maps(stats['recentClients']),
        invoices: _maps(stats['recentInvoices']),
        onOpen: onOpen,
      ),
    ];

    final reduce = AppMotion.reduce(context);
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
      children: [
        for (var i = 0; i < sections.length; i++)
          reduce
              ? sections[i]
              : sections[i]
                    .animate(delay: (40 * math.min(i, 8)).ms)
                    .fadeIn(duration: 300.ms, curve: Curves.easeOutExpo)
                    .scaleXY(
                      begin: 0.97,
                      duration: AppMotion.springDuration,
                      curve: AppMotion.spring,
                    ),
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

  static String? _momText(num? pct) =>
      pct == null ? null : '${pct >= 0 ? '+' : '−'}${pct.abs().round()}%';

  static String? _deltaText(num? d) =>
      d == null || d == 0 ? null : '${d > 0 ? '+' : '−'}${d.abs().round()}';
}

// ── Shared bits ───────────────────────────────────────────────────────────

TextStyle _sat(double size, {Color? color, FontWeight? weight}) => TextStyle(
  fontFamily: 'Satoshi',
  fontSize: size,
  color: color ?? AppColors.text,
  fontWeight: weight ?? FontWeight.w500,
);

/// Clash Display carries ₹ (Satoshi does not), so money uses it.
TextStyle _money(double size, {Color? color}) => AppText.display(
  TextStyle(
    fontSize: size,
    color: color ?? AppColors.text,
    fontWeight: FontWeight.w600,
    letterSpacing: -0.3,
  ),
);

class _SectionHead extends StatelessWidget {
  const _SectionHead(this.title, {this.badge, this.trailing, this.onTrailing});

  final String title;
  final int? badge;
  final String? trailing;
  final VoidCallback? onTrailing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 22, 4, 10),
      child: Row(
        children: [
          Text(title, style: _sat(15, weight: FontWeight.w700)),
          if (badge != null && badge! > 0) ...[
            const SizedBox(width: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
              decoration: BoxDecoration(
                color: AppColors.accent,
                borderRadius: AppRadius.pillAll,
              ),
              child: Text(
                '$badge',
                style: _sat(
                  11,
                  color: AppColors.onAccent,
                  weight: FontWeight.w700,
                ),
              ),
            ),
          ],
          const SizedBox(width: 12),
          if (trailing != null)
            Expanded(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: onTrailing == null
                    ? null
                    : () {
                        Haptic.tap();
                        onTrailing!();
                      },
                child: Text(
                  trailing!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.right,
                  style: _sat(
                    12.5,
                    color: onTrailing == null
                        ? AppColors.textMuted
                        : AppColors.accent,
                    weight: FontWeight.w700,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// White card with hairline + soft shadow, rows separated by hairlines.
class _ListCard extends StatelessWidget {
  const _ListCard({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: AppElevation.card,
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0)
              Divider(height: 1, indent: 64, color: AppColors.borderSoft),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({
    required this.leading,
    required this.title,
    required this.subtitle,
    this.trailing,
    this.onTap,
  });

  final Widget leading;
  final String title;
  final String subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap == null
            ? null
            : () {
                Haptic.tap();
                onTap!();
              },
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              leading,
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: _sat(14, weight: FontWeight.w700),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: _sat(12.5, color: AppColors.textMuted),
                    ),
                  ],
                ),
              ),
              if (trailing != null) ...[const SizedBox(width: 8), trailing!],
              if (onTap != null) ...[
                const SizedBox(width: 4),
                Icon(
                  LucideIcons.chevron_right,
                  size: 18,
                  color: AppColors.textFaint,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _IconTile extends StatelessWidget {
  const _IconTile(this.icon, this.color);

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 38,
      height: 38,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: AppRadius.mdAll,
      ),
      child: Icon(icon, size: 19, color: color),
    );
  }
}

// ── Header ────────────────────────────────────────────────────────────────

class _Header extends StatelessWidget {
  const _Header({
    required this.date,
    required this.greeting,
    required this.unread,
    this.onSearch,
    this.onNotifications,
  });

  final String date;
  final String greeting;
  final int unread;
  final VoidCallback? onSearch;
  final VoidCallback? onNotifications;

  @override
  Widget build(BuildContext context) {
    Widget iconBtn(Widget icon, String tip, VoidCallback? onTap) => IconButton(
      onPressed: onTap == null
          ? null
          : () {
              Haptic.tap();
              onTap();
            },
      tooltip: tip,
      icon: icon,
    );
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 4, 0, 14),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(date, style: _sat(12.5, color: AppColors.textMuted)),
                const SizedBox(height: 2),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Text(
                    greeting,
                    maxLines: 1,
                    style: AppText.display(
                      TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w600,
                        color: AppColors.text,
                        letterSpacing: -0.3,
                      ),
                      tabular: false,
                    ),
                  ),
                ),
              ],
            ),
          ),
          iconBtn(
            Icon(LucideIcons.search, size: 21, color: AppColors.text),
            'Global search',
            onSearch,
          ),
          iconBtn(
            Stack(
              clipBehavior: Clip.none,
              children: [
                Icon(LucideIcons.bell, size: 21, color: AppColors.text),
                if (unread > 0)
                  Positioned(
                    right: 0,
                    top: 0,
                    child: Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: AppColors.red,
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: AppColors.background,
                          width: 1.5,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            unread > 0 ? 'Notifications, $unread unread' : 'Notifications',
            onNotifications,
          ),
        ],
      ),
    );
  }
}

// ── Hero ──────────────────────────────────────────────────────────────────

/// Paid total for one hero period, with change vs the previous period.
typedef _PeriodTotal = ({double paid, num? change});

/// Reads the API's `revenuePeriods` (week / month / year). Null when an
/// older API does not send it: the hero then shows this month only.
Map<String, _PeriodTotal>? _periods(Object? raw, bool inr) {
  if (raw is! Map) return null;
  final out = <String, _PeriodTotal>{};
  for (final key in const ['week', 'month', 'year']) {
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

class _HeroCard extends StatefulWidget {
  const _HeroCard({
    required this.collected,
    required this.series,
    required this.mom,
    required this.outstanding,
    required this.overdue,
    required this.won,
    required this.currency,
    this.periods,
  });

  final double collected;
  final List<double> series;
  final num? mom;
  final double outstanding;
  final double overdue;
  final int won;
  final String currency;
  final Map<String, _PeriodTotal>? periods;

  @override
  State<_HeroCard> createState() => _HeroCardState();
}

class _HeroCardState extends State<_HeroCard> {
  static const _labels = {'week': 'Week', 'month': 'Month', 'year': 'Year'};
  static const _titles = {
    'week': 'Collected last 7 days',
    'month': 'Collected this month',
    'year': 'Collected this year',
  };
  String _period = 'month';

  Widget _switch() {
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.10),
        borderRadius: AppRadius.pillAll,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final e in _labels.entries)
            Semantics(
              button: true,
              selected: e.key == _period,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => setState(() => _period = e.key),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  constraints: const BoxConstraints(minHeight: 28),
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  decoration: BoxDecoration(
                    color: e.key == _period ? Colors.white : Colors.transparent,
                    borderRadius: AppRadius.pillAll,
                  ),
                  child: Text(
                    e.value,
                    style: _sat(
                      12,
                      color: e.key == _period
                          ? AppColors.navyDeep
                          : Colors.white.withValues(alpha: 0.75),
                      weight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final periods = widget.periods;
    final current = periods?[_period];
    final collected = current?.paid ?? widget.collected;
    final mom = current != null ? current.change : widget.mom;
    final series = widget.series;
    final outstanding = widget.outstanding;
    final overdue = widget.overdue;
    final won = widget.won;
    final currency = widget.currency;
    // The 6-month trend line only makes sense next to the month figure.
    final hasChart =
        _period == 'month' && series.length > 1 && series.any((v) => v > 0);
    final white60 = Colors.white.withValues(alpha: 0.62);
    Widget sub(String label, String value, {Color? color}) => Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: _sat(11.5, color: white60)),
          const SizedBox(height: 3),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: RollingNumber(
              value,
              style: _money(15, color: color ?? Colors.white),
            ),
          ),
        ],
      ),
    );

    return Container(
      padding: const EdgeInsets.fromLTRB(18, 18, 18, 16),
      decoration: BoxDecoration(
        borderRadius: AppRadius.xlAll,
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.accent, AppColors.navyDeep],
        ),
        boxShadow: AppShadows.soft,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (periods != null) ...[_switch(), const SizedBox(height: 14)],
          Row(
            children: [
              Expanded(
                child: Text(
                  _titles[_period]!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: _sat(12.5, color: white60),
                ),
              ),
              // Nothing collected yet: a "down 100%" badge says nothing useful.
              if (mom != null && collected > 0)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.14),
                    borderRadius: AppRadius.pillAll,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        mom >= 0
                            ? LucideIcons.trending_up
                            : LucideIcons.trending_down,
                        size: 13,
                        color: Colors.white,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        '${mom.abs().round()}%',
                        style: _sat(
                          11.5,
                          color: Colors.white,
                          weight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
          const SizedBox(height: 6),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: RollingNumber(
              Fmt.money(collected, currency: currency),
              style: _money(34, color: Colors.white),
            ),
          ),
          if (hasChart) ...[
            const SizedBox(height: 10),
            SizedBox(height: 48, child: _MiniArea(series)),
          ],
          const SizedBox(height: 14),
          Container(height: 1, color: Colors.white.withValues(alpha: 0.12)),
          const SizedBox(height: 12),
          Row(
            children: [
              sub('Outstanding', Fmt.money(outstanding, currency: currency)),
              sub(
                'Overdue',
                Fmt.money(overdue, currency: currency),
                color: overdue > 0 ? const Color(0xFFFFB4B4) : null,
              ),
              sub('Won leads', '$won'),
            ],
          ),
        ],
      ),
    );
  }
}

/// Axis-free white area line — shape only, the hero number carries the value.
class _MiniArea extends StatelessWidget {
  const _MiniArea(this.values);

  final List<double> values;

  @override
  Widget build(BuildContext context) {
    final maxY = values.fold<double>(0, math.max);
    // Grows from the baseline; new data regrows (key). fl_chart's own
    // tween is off so the two don't fight.
    return TweenAnimationBuilder<double>(
      key: ValueKey('${values.join(',')}#${MotionEpoch.of(context)}'),
      tween: Tween(begin: 0, end: 1),
      duration: AppMotion.reduce(context)
          ? Duration.zero
          : const Duration(milliseconds: 700),
      curve: AppMotion.emphasized,
      builder: (context, t, _) => _chart(maxY, t),
    );
  }

  Widget _chart(double maxY, double t) {
    final spots = [
      for (var i = 0; i < values.length; i++)
        FlSpot(i.toDouble(), values[i] * t),
    ];
    return LineChart(
      duration: Duration.zero,
      LineChartData(
        minY: 0,
        maxY: maxY > 0 ? maxY : null,
        gridData: const FlGridData(show: false),
        titlesData: const FlTitlesData(show: false),
        borderData: FlBorderData(show: false),
        lineTouchData: const LineTouchData(enabled: false),
        lineBarsData: [
          LineChartBarData(
            spots: spots,
            isCurved: true,
            preventCurveOverShooting: true,
            color: Colors.white,
            barWidth: 2,
            dotData: const FlDotData(show: false),
            belowBarData: BarAreaData(
              show: true,
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Colors.white.withValues(alpha: 0.28),
                  Colors.white.withValues(alpha: 0),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ── Quick actions ─────────────────────────────────────────────────────────

/// Quick create sheet (mockup "Quick create sheet"): every create flow in
/// one list, opened from the Home "More" quick action.
void _showCreateSheet(
  BuildContext context,
  bool canSearchLeads,
  void Function(WidgetBuilder) onOpen,
) {
  final items = <(IconData, String, String?, Widget Function())>[
    (
      LucideIcons.user_plus,
      'Lead',
      'Add a person or business manually',
      () => const LeadFormScreen(),
    ),
    (
      LucideIcons.file_plus,
      'Proposal',
      'Scope, pricing and timeline for a lead',
      () => const ProposalFormScreen(),
    ),
    (
      LucideIcons.receipt,
      'Invoice',
      'Bill a client, share a pay link',
      () => const InvoiceFormScreen(),
    ),
    (LucideIcons.building, 'Client', null, () => const ClientFormScreen()),
    (LucideIcons.folder_plus, 'Project', null, () => const ProjectFormScreen()),
    (LucideIcons.mail, 'Email', null, () => const ComposeEmailScreen()),
    if (canSearchLeads)
      (
        LucideIcons.scan_search,
        'Find leads',
        'Search businesses by city and type',
        () => const LeadSearchScreen(),
      ),
  ];
  Haptic.tap();
  showAppSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            const SheetGrabber(),
            Padding(
              padding: const EdgeInsets.fromLTRB(6, 0, 6, 8),
              child: Text(
                'Create',
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                  fontFamily: 'Clash Display',
                ),
              ),
            ),
            ListGroup(
              flat: true,
              children: [
                for (final it in items)
                  ListRow(
                    title: it.$2,
                    subtitle: it.$3,
                    leading: IconTile(it.$1),
                    chevron: true,
                    onTap: () {
                      Navigator.of(ctx).pop();
                      onOpen((_) => it.$4());
                    },
                  ),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({
    required this.actions,
    required this.onOpen,
    required this.onMore,
  });

  final List<(IconData, String, Widget Function())> actions;
  final void Function(WidgetBuilder) onOpen;
  final void Function(BuildContext) onMore;

  @override
  Widget build(BuildContext context) {
    final all = [
      ...actions,
      (LucideIcons.layout_grid, 'More', null as Widget Function()?),
    ];
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Row(
        children: [
          for (var i = 0; i < all.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(
              child: Pressable(
                onPressed: () {
                  final open = all[i].$3;
                  if (open == null) return onMore(context);
                  Haptic.tap();
                  onOpen((_) => open());
                },
                borderRadius: AppRadius.lgAll,
                child: Container(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  decoration: AppElevation.card.copyWith(
                    borderRadius: AppRadius.lgAll,
                  ),
                  child: Column(
                    children: [
                      Container(
                        width: 34,
                        height: 34,
                        decoration: BoxDecoration(
                          color: AppColors.tint,
                          shape: BoxShape.circle,
                        ),
                        child: Icon(
                          all[i].$1,
                          size: 18,
                          color: AppColors.accent,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        all[i].$2,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: _sat(12, weight: FontWeight.w700),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

// ── Today ─────────────────────────────────────────────────────────────────

class _TodaySection extends StatelessWidget {
  const _TodaySection({
    required this.followUps,
    required this.overdue,
    required this.overdueCurrency,
    required this.onOpen,
  });

  final List<Map<String, dynamic>> followUps;
  final List<Map<String, dynamic>> overdue;
  final String overdueCurrency;
  final void Function(WidgetBuilder) onOpen;

  static String _dueText(Map<String, dynamic> lead) {
    final date = DateTime.tryParse('${lead['follow_up_at']}');
    final time = lead['follow_up_time'] as String?;
    final now = DateTime.now();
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
      for (final l in followUps)
        _Row(
          leading: _IconTile(LucideIcons.phone_call, AppColors.amber),
          title: 'Follow up · ${l['name'] ?? '—'}',
          subtitle: [
            if ((l['company'] ?? '').toString().isNotEmpty) '${l['company']}',
            _dueText(l),
          ].join(' · '),
          onTap: () => onOpen((_) => LeadDetailScreen(lead: l)),
        ),
      for (final inv in overdue.take(3))
        _Row(
          leading: _IconTile(LucideIcons.circle_alert, AppColors.red),
          title: '${inv['invoice_number'] ?? 'Invoice'} overdue',
          subtitle: [
            if (inv['client'] is Map) '${(inv['client'] as Map)['name']}',
            Fmt.moneyWithCurrency(
              (inv['total'] as num?)?.toDouble(),
              inv['currency'] as String?,
            ),
          ].join(' · '),
          onTap: () => onOpen((_) => InvoiceDetailScreen(invoice: inv)),
        ),
    ];
    final count = followUps.length + overdue.length;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _SectionHead('To do', badge: count),
        if (rows.isEmpty)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: AppElevation.card,
            child: Row(
              children: [
                _IconTile(LucideIcons.check_check, AppColors.emerald),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'All clear',
                        style: _sat(14, weight: FontWeight.w700),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'No follow-ups or overdue invoices.',
                        style: _sat(12.5, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          )
        else
          _ListCard(children: rows),
      ],
    );
  }
}

// ── Needs your move ───────────────────────────────────────────────────────

class _NeedsMoveSection extends StatelessWidget {
  const _NeedsMoveSection({required this.items, required this.onOpen});

  final List<Map<String, dynamic>> items;
  final void Function(WidgetBuilder) onOpen;

  @override
  Widget build(BuildContext context) {
    final mine = items.where((m) => m['turn'] == 'you').toList();
    final waiting = items.length - mine.length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _SectionHead('Needs your move', badge: mine.length),
        _ListCard(
          children: [
            for (final m in mine.take(5))
              _Row(
                leading: _IconTile(LucideIcons.arrow_right, AppColors.accent),
                title: m['client_name'] == m['project']
                    ? '${m['client_name']}'
                    : '${m['client_name']} · ${m['project']}',
                subtitle: '${m['label']}',
                onTap: () => onOpen(
                  (_) => ClientDetailScreen(
                    client: {'id': m['client_id'], 'name': m['client_name']},
                  ),
                ),
              ),
          ],
        ),
        if (mine.length > 5 || waiting > 0)
          Padding(
            padding: const EdgeInsets.only(top: 8, left: 4),
            child: Text(
              [
                if (mine.length > 5) '+${mine.length - 5} more',
                if (waiting > 0) '$waiting waiting on clients',
              ].join(' · '),
              style: _sat(12, color: AppColors.textMuted),
            ),
          ),
      ],
    );
  }
}

// ── KPI tiles ─────────────────────────────────────────────────────────────

class _KpiRow extends StatelessWidget {
  const _KpiRow({required this.tiles});

  /// (label, value, delta-or-note)
  final List<(String, int, String?)> tiles;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 22),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < tiles.length; i++) ...[
              if (i > 0) const SizedBox(width: 8),
              Expanded(
                child: Container(
                  padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
                  decoration: AppElevation.card.copyWith(
                    borderRadius: AppRadius.lgAll,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        tiles[i].$1,
                        style: _sat(12, color: AppColors.textMuted),
                      ),
                      const SizedBox(height: 4),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: RollingNumber(
                          '${tiles[i].$2}',
                          style: _money(24),
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        tiles[i].$3 ?? ' ',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: _sat(
                          11.5,
                          weight: FontWeight.w700,
                          color: tiles[i].$3 == null
                              ? AppColors.textFaint
                              : tiles[i].$3!.startsWith('−')
                              ? AppColors.red
                              : tiles[i].$3!.startsWith('+')
                              ? AppColors.emerald
                              : AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

// ── Pipeline ──────────────────────────────────────────────────────────────

/// All six lead statuses as one stacked bar + a two-column legend.
class _PipelineCard extends StatelessWidget {
  const _PipelineCard({required this.stats, required this.conversionRate});

  final Map<String, dynamic> stats;
  final String conversionRate;

  static const _keys = [
    ('inquiry', 'inquiryLeads'),
    ('discovery', 'discoveryLeads'),
    ('proposal', 'proposalLeads'),
    ('in_progress', 'inProgressLeads'),
    ('completed', 'completedLeads'),
    ('lost', 'lostLeads'),
  ];

  @override
  Widget build(BuildContext context) {
    final metas = Status.leads;
    final parts = [
      for (final k in _keys)
        (metas[k.$1]!, (stats[k.$2] as num?)?.toInt() ?? 0),
    ];
    final total = parts.fold<int>(0, (s, p) => s + p.$2);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _SectionHead(
          'Lead pipeline',
          trailing: '$total leads · $conversionRate% won',
        ),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: AppElevation.card,
          child: Column(
            children: [
              ClipRRect(
                borderRadius: AppRadius.pillAll,
                child: SizedBox(
                  height: 10,
                  child: TweenAnimationBuilder<double>(
                    key: ValueKey(MotionEpoch.of(context)),
                    tween: Tween(begin: 0, end: 1),
                    duration: AppMotion.softDuration,
                    curve: AppMotion.soft,
                    builder: (_, t, _) => Row(
                      children: [
                        for (final p in parts)
                          if (p.$2 > 0)
                            Expanded(
                              flex: math.max(1, (p.$2 * 1000 * t).round()),
                              child: Container(
                                margin: const EdgeInsets.only(right: 2),
                                color: p.$1.color,
                              ),
                            ),
                        if (t < 1)
                          Expanded(
                            flex: math.max(1, (total * 1000 * (1 - t)).round()),
                            child: Container(color: AppColors.overlay),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Wrap(
                runSpacing: 8,
                children: [
                  for (final p in parts)
                    FractionallySizedBox(
                      widthFactor: 0.5,
                      child: Row(
                        children: [
                          Container(
                            width: 8,
                            height: 8,
                            decoration: BoxDecoration(
                              color: p.$1.color,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              p.$1.label,
                              style: _sat(12.5, color: AppColors.textMuted),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.only(right: 12),
                            child: RollingNumber(
                              '${p.$2}',
                              style: AppText.tabular(
                                _sat(13, weight: FontWeight.w700),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

// ── Activity ──────────────────────────────────────────────────────────────

/// Recent leads, clients and invoices merged into one time-ordered feed.
/// Zero-data dashboard: three first steps instead of empty cards.
class _GetStarted extends StatelessWidget {
  const _GetStarted({required this.onOpen});

  final void Function(WidgetBuilder) onOpen;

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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _SectionHead('Get started'),
        _ListCard(
          children: [
            for (final (i, st) in steps.indexed)
              _Row(
                leading: Container(
                  width: 36,
                  height: 36,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: AppColors.tint,
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    '${i + 1}',
                    style: TextStyle(
                      color: AppColors.accent,
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                ),
                title: st.$1,
                subtitle: st.$2,
                onTap: () => onOpen((_) => st.$3()),
              ),
          ],
        ),
      ],
    );
  }
}

class _ActivityFeed extends StatelessWidget {
  const _ActivityFeed({
    required this.leads,
    required this.clients,
    required this.invoices,
    required this.onOpen,
  });

  final List<Map<String, dynamic>> leads;
  final List<Map<String, dynamic>> clients;
  final List<Map<String, dynamic>> invoices;
  final void Function(WidgetBuilder) onOpen;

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
      switch (e.$1) {
        case 'invoice':
          final meta = Status.get(Status.invoices, m['status'] as String?);
          return _Row(
            leading: _IconTile(LucideIcons.receipt, AppColors.accent),
            title: '${m['invoice_number'] ?? 'Invoice'}',
            subtitle: [
              if (m['client'] is Map) '${(m['client'] as Map)['name']}',
              Fmt.moneyWithCurrency(
                (m['total'] as num?)?.toDouble(),
                m['currency'] as String?,
              ),
              ago,
            ].join(' · '),
            trailing: StatusBadge(meta: meta),
            onTap: () => onOpen((_) => InvoiceDetailScreen(invoice: m)),
          );
        case 'client':
          final meta = Status.get(Status.clients, m['status'] as String?);
          return _Row(
            leading: _IconTile(LucideIcons.building, AppColors.violet),
            title: '${m['name'] ?? '—'}',
            subtitle: 'New client · $ago',
            trailing: StatusBadge(meta: meta),
            onTap: () => onOpen((_) => ClientDetailScreen(client: m)),
          );
        default:
          final meta = Status.get(Status.leads, m['status'] as String?);
          return _Row(
            leading: _IconTile(LucideIcons.user_round, AppColors.sky),
            title: '${m['name'] ?? '—'}',
            subtitle: [
              'New lead',
              if ((m['company'] ?? '').toString().isNotEmpty) '${m['company']}',
              ago,
            ].join(' · '),
            trailing: StatusBadge(meta: meta),
            onTap: () => onOpen((_) => LeadDetailScreen(lead: m)),
          );
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _SectionHead(
          'Activity',
          trailing: 'All leads',
          onTrailing: () => homeTab.value = 1,
        ),
        _ListCard(children: [for (final e in items.take(6)) row(e)]),
      ],
    );
  }
}
