import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/list_kit.dart';
import 'lead_search_controller.dart';
import 'lead_search_models.dart';
import 'lead_search_repository.dart';
import 'suggest_field.dart';

class LeadSearchScreen extends StatefulWidget {
  const LeadSearchScreen({super.key, this.controller});

  /// Pass a controller in tests. When null the screen owns its own.
  final LeadSearchController? controller;

  @override
  State<LeadSearchScreen> createState() => _LeadSearchScreenState();
}

class _LeadSearchScreenState extends State<LeadSearchScreen>
    with WidgetsBindingObserver {
  late final LeadSearchController _controller;
  late final bool _ownsController;

  final _city = TextEditingController();
  final _category = TextEditingController();
  final _maxResults = TextEditingController(
    text: '$leadSearchDefaultMaxResults',
  );
  bool _forceRefresh = false;
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _ownsController = widget.controller == null;
    _controller = widget.controller ?? LeadSearchController();
    WidgetsBinding.instance.addObserver(this);
    _controller.refresh();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Polling stops in the background and resumes (with a fresh list) on return.
    switch (state) {
      case AppLifecycleState.resumed:
        _controller.resume();
      case AppLifecycleState.inactive:
      case AppLifecycleState.hidden:
      case AppLifecycleState.paused:
      case AppLifecycleState.detached:
        _controller.pause();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _city.dispose();
    _category.dispose();
    _maxResults.dispose();
    _scroll.dispose();
    if (_ownsController) _controller.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    Haptic.tap();
    await _controller.submit(
      city: _city.text,
      category: _category.text,
      maxResultsText: _maxResults.text,
      forceRefresh: _forceRefresh,
    );
  }

  /// Tapping a recent search fills the form with its city and business type, ready to run again.
  /// It does not start a search, so nothing counts toward the monthly budget.
  void _useRecent(SearchJob job) {
    Haptic.tap();
    _city.text = job.city;
    _category.text = job.category;
    if (_scroll.hasClients) {
      _scroll.animateTo(
        0,
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOutCubic,
      );
    }
    Toast.info(
      context,
      'Filled in from the recent search. Tap Run search to start.',
    );
  }

  void _stepMax(int delta) {
    final n =
        int.tryParse(_maxResults.text.trim()) ?? leadSearchDefaultMaxResults;
    _maxResults.text = '${(n + delta).clamp(1, 50)}';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: ListenableBuilder(
        listenable: _controller,
        builder: (context, _) {
          final c = _controller;
          final err = c.loadError;
          // Standard error views: 401 → session expired, 403 → "Not permitted",
          // and a failed first load. Later refresh failures stay inline.
          if (err != null &&
              (c.budget == null || (err is ApiException && err.isAuthError))) {
            return Column(
              children: [
                const PageHead(title: 'Find leads'),
                Expanded(
                  child: ErrorStateView(error: err, onRetry: c.refresh),
                ),
              ],
            );
          }
          return RefreshIndicator(
            onRefresh: c.refresh,
            color: AppColors.accent,
            backgroundColor: AppColors.overlay,
            child: ListView(
              controller: _scroll,
              padding: const EdgeInsets.only(bottom: navSpace),
              children: [
                const PageHead(title: 'Find leads'),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Search businesses by city and type.',
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 16,
                        ),
                      ),
                      const SizedBox(height: 8),
                      SuggestField(
                        controller: _city,
                        label: 'City',
                        hint: 'e.g. Rajkot',
                        icon: LucideIcons.map_pin,
                        fetch: _controller.repository.cities,
                      ),
                      SuggestField(
                        controller: _category,
                        label: 'Business type',
                        hint: 'e.g. Dental clinic',
                        icon: LucideIcons.store,
                        fetch: _controller.repository.categories,
                      ),
                      _SettingCard(
                        title: 'Max results',
                        subtitle: 'From 1 to 50',
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton.filled(
                              style: _stepStyle,
                              tooltip: 'Fewer',
                              onPressed: () => _stepMax(-1),
                              icon: const Icon(LucideIcons.minus, size: 18),
                            ),
                            SizedBox(
                              width: 48,
                              child: TextField(
                                controller: _maxResults,
                                keyboardType: TextInputType.number,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  color: AppColors.text,
                                  fontSize: 16,
                                  fontWeight: FontWeight.w500,
                                  fontFamily: 'Bricolage',
                                ),
                                decoration: const InputDecoration(
                                  isDense: true,
                                  filled: false,
                                  border: InputBorder.none,
                                  enabledBorder: InputBorder.none,
                                  focusedBorder: InputBorder.none,
                                  contentPadding: EdgeInsets.symmetric(
                                    vertical: 8,
                                  ),
                                ),
                              ),
                            ),
                            IconButton.filled(
                              style: _stepStyle,
                              tooltip: 'More',
                              onPressed: () => _stepMax(1),
                              icon: const Icon(LucideIcons.plus, size: 18),
                            ),
                          ],
                        ),
                      ),
                      _SettingCard(
                        title: 'Force refresh',
                        subtitle: 'Runs a fresh search. Still counts toward this month’s budget.',
                        trailing: Switch(
                          value: _forceRefresh,
                          onChanged: (v) => setState(() => _forceRefresh = v),
                        ),
                      ),
                      if (c.submitError != null) ...[
                        const SizedBox(height: 10),
                        Text(
                          c.submitError!,
                          style: TextStyle(color: AppColors.red, fontSize: 13),
                        ),
                      ],
                      if (c.isBlocked) ...[
                        const SizedBox(height: 10),
                        Text(
                          leadSearchLimitReached,
                          style: TextStyle(
                            color: AppColors.red,
                            fontSize: 13.5,
                          ),
                        ),
                      ],
                      const SizedBox(height: 20),
                      FilledButton(
                        onPressed: c.canSubmit ? _submit : null,
                        style: FilledButton.styleFrom(
                          minimumSize: const Size.fromHeight(54),
                        ),
                        child: BusySwap(
                          busy: c.submitting,
                          child: const Text('Run search'),
                        ),
                      ),
                      const SizedBox(height: 30),
                      _BudgetBar(budget: c.budget, loading: c.loading),
                      const SectionHead('Recent searches'),
                      _RecentList(
                        jobs: c.jobs,
                        loadError: c.loadError,
                        onUse: _useRecent,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

ButtonStyle get _stepStyle => IconButton.styleFrom(
  backgroundColor: AppColors.overlay,
  foregroundColor: AppColors.text,
);

/// Card row with a title, a note and a control on the right.
class _SettingCard extends StatelessWidget {
  const _SettingCard({
    required this.title,
    required this.subtitle,
    required this.trailing,
  });

  final String title;
  final String subtitle;
  final Widget trailing;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: AppColors.border)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                    fontFamily: 'Bricolage',
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 12.5,
                    fontFamily: 'Bricolage',
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          trailing,
        ],
      ),
    );
  }
}

class _BudgetBar extends StatelessWidget {
  const _BudgetBar({required this.budget, required this.loading});

  final BudgetState? budget;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final b = budget;
    final color = switch (b?.level) {
      BudgetLevel.blocked => AppColors.red,
      BudgetLevel.warning => AppColors.amber,
      _ => AppColors.accent,
    };
    final caption = b == null
        ? (loading ? '' : 'Unavailable')
        : '${(b.limit - b.used).clamp(0, b.limit)} / ${b.limit} left';
    return Semantics(
      label: b == null
          ? 'Monthly search budget'
          : 'Searches used this month: ${b.used} of ${b.limit}',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Searches this month',
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 17,
                    fontWeight: FontWeight.w500,
                    fontFamily: 'Bricolage',
                  ),
                ),
              ),
              Text(
                caption,
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 13.5,
                  fontFamily: 'Bricolage',
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: AppRadius.pillAll,
            child: LinearProgressIndicator(
              // Indeterminate while the first check runs.
              value: b == null
                  ? (loading ? null : 0)
                  : (b.percent / 100).clamp(0.0, 1.0),
              color: color,
              backgroundColor: AppColors.overlay,
              minHeight: 6,
            ),
          ),
        ],
      ),
    );
  }
}

class _RecentList extends StatelessWidget {
  const _RecentList({
    required this.jobs,
    required this.loadError,
    required this.onUse,
  });

  final List<SearchJob> jobs;
  final Object? loadError;
  final void Function(SearchJob job) onUse;

  @override
  Widget build(BuildContext context) {
    if (jobs.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Text(
          loadError != null ? 'Could not load searches.' : 'No searches yet.',
          style: TextStyle(color: AppColors.textMuted, fontSize: 13),
        ),
      );
    }
    return ListGroup(
      children: [
        for (final job in jobs) _JobRow(job: job, onTap: () => onUse(job)),
      ],
    );
  }
}

class _JobRow extends StatelessWidget {
  const _JobRow({required this.job, required this.onTap});

  final SearchJob job;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ago = job.createdAt == null ? '' : Fmt.timeAgo(job.createdAt);
    final (IconData icon, Color color) = switch (job.status) {
      'done' => (LucideIcons.check, AppColors.emerald),
      'failed' => (LucideIcons.circle_alert, AppColors.red),
      'cancelled' => (LucideIcons.x, AppColors.textMuted),
      'running' => (LucideIcons.loader, AppColors.accent),
      _ => (LucideIcons.clock, AppColors.amber),
    };
    final subtitle = switch (job.status) {
      'done' => [
        if (job.resultCount != null) '${job.resultCount} leads found',
        if (job.fromCache) 'from cache',
        if (ago.isNotEmpty) ago,
      ].join(' · '),
      'failed' =>
        (job.error != null && job.error!.isNotEmpty)
            ? job.error!
            : 'Search failed',
      'running' => ago.isEmpty ? 'Searching…' : 'Started $ago',
      'pending' => 'Queued',
      _ => [job.statusLabel, if (ago.isNotEmpty) ago].join(' · '),
    };
    return ListRow(
      title: '${job.category} · ${job.city}',
      subtitle: subtitle,
      subtitleMaxLines: 2,
      semanticLabel:
          'Recent search ${job.category} in ${job.city}. Fill the form with it',
      onTap: onTap,
      leading: job.status == 'running'
          ? const SizedBox.square(
              dimension: 42,
              child: Center(child: AppSpinner(size: 20)),
            )
          : IconTile(icon, color: color),
      trailing: StatusPill(label: job.statusLabel, color: color, dense: true),
    );
  }
}
