import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../shared/widgets/error_views.dart';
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Lead search')),
      body: ListenableBuilder(
        listenable: _controller,
        builder: (context, _) {
          final c = _controller;
          final err = c.loadError;
          // Standard error views: 401 → session expired, 403 → "Not permitted",
          // and a failed first load. Later refresh failures stay inline.
          if (err != null &&
              (c.budget == null || (err is ApiException && err.isAuthError))) {
            return ErrorStateView(error: err, onRetry: c.refresh);
          }
          return RefreshIndicator(
            onRefresh: c.refresh,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
              children: [
                _BudgetBar(budget: c.budget, loading: c.loading),
                if (c.isBlocked) ...[
                  const SizedBox(height: 8),
                  Text(
                    leadSearchLimitReached,
                    style: TextStyle(color: AppColors.red, fontSize: 13),
                  ),
                ],
                const SizedBox(height: 20),
                SuggestField(
                  controller: _city,
                  label: 'City',
                  hint: 'e.g. Rajkot',
                  fetch: _controller.repository.cities,
                ),
                const SizedBox(height: 12),
                SuggestField(
                  controller: _category,
                  label: 'Business type',
                  hint: 'e.g. Dental clinic',
                  fetch: _controller.repository.categories,
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _maxResults,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Max results (1–50)',
                  ),
                ),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  value: _forceRefresh,
                  onChanged: (v) => setState(() => _forceRefresh = v ?? false),
                  title: const Text('Force refresh'),
                  subtitle: Text(
                    'Runs a fresh search. Still counts toward this month’s budget.',
                    style: TextStyle(color: AppColors.textMuted, fontSize: 12),
                  ),
                ),
                if (c.submitError != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    c.submitError!,
                    style: TextStyle(color: AppColors.red, fontSize: 13),
                  ),
                ],
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: c.canSubmit ? _submit : null,
                  child: Text(c.submitting ? 'Queuing…' : 'Run search'),
                ),
                const SizedBox(height: 28),
                Text(
                  'Recent searches',
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: AppColors.text,
                  ),
                ),
                const SizedBox(height: 8),
                _RecentList(jobs: c.jobs, loadError: c.loadError),
              ],
            ),
          );
        },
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
    if (b == null) {
      return Text(
        loading ? 'Checking this month’s budget…' : 'Budget unavailable.',
        style: TextStyle(color: AppColors.textMuted, fontSize: 13),
      );
    }
    final color = switch (b.level) {
      BudgetLevel.blocked => AppColors.red,
      BudgetLevel.warning => AppColors.amber,
      BudgetLevel.ok => AppColors.accent,
    };
    return Semantics(
      label: 'Searches used this month: ${b.used} of ${b.limit}',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${b.used} / ${b.limit} searches this month',
            style: TextStyle(color: AppColors.text, fontSize: 14),
          ),
          const SizedBox(height: 6),
          LinearProgressIndicator(
            value: (b.percent / 100).clamp(0.0, 1.0),
            color: color,
            backgroundColor: AppColors.border,
            minHeight: 6,
          ),
        ],
      ),
    );
  }
}

class _RecentList extends StatelessWidget {
  const _RecentList({required this.jobs, required this.loadError});

  final List<SearchJob> jobs;
  final Object? loadError;

  @override
  Widget build(BuildContext context) {
    if (jobs.isEmpty) {
      return Text(
        loadError != null ? 'Could not load searches.' : 'No searches yet.',
        style: TextStyle(color: AppColors.textMuted, fontSize: 13),
      );
    }
    return Column(children: [for (final job in jobs) _JobRow(job: job)]);
  }
}

class _JobRow extends StatelessWidget {
  const _JobRow({required this.job});

  final SearchJob job;

  @override
  Widget build(BuildContext context) {
    final details = [
      job.statusLabel,
      if (job.status == 'done' && job.resultCount != null)
        '${job.resultCount} results',
      if (job.fromCache) 'from cache',
    ].join(' · ');
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.card,
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${job.category} · ${job.city}',
            style: TextStyle(color: AppColors.text, fontSize: 14),
          ),
          const SizedBox(height: 4),
          Text(
            details,
            style: TextStyle(color: AppColors.textMuted, fontSize: 12),
          ),
          if (job.error != null && job.error!.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              job.error!,
              style: TextStyle(color: AppColors.red, fontSize: 12),
            ),
          ],
        ],
      ),
    );
  }
}
