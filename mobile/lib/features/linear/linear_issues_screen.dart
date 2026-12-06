import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';

class LinearIssuesScreen extends StatefulWidget {
  const LinearIssuesScreen({super.key});

  @override
  State<LinearIssuesScreen> createState() => _LinearIssuesScreenState();
}

const _stateFilters = [
  ('all', 'All'),
  ('Backlog', 'Backlog'),
  ('Todo', 'Todo'),
  ('In Progress', 'In Progress'),
  ('Done', 'Done'),
  ('Canceled', 'Canceled'),
];

Color _hex(String? hex) {
  final v = int.tryParse((hex ?? '').replaceFirst('#', ''), radix: 16);
  return v == null ? AppColors.textMuted : Color(0xFF000000 | v);
}

/// Linear priority: 1 urgent … 4 low, 0/null none.
(IconData, Color, String) _priority(int? p) => switch (p) {
  1 => (LucideIcons.octagon_alert, AppColors.red, 'Urgent'),
  2 => (LucideIcons.signal_high, AppColors.amber, 'High'),
  3 => (LucideIcons.signal_medium, AppColors.sky, 'Medium'),
  4 => (LucideIcons.signal_low, AppColors.textMuted, 'Low'),
  _ => (LucideIcons.signal_zero, AppColors.textFaint, 'No priority'),
};

class _LinearIssuesScreenState extends State<LinearIssuesScreen> {
  final _search = TextEditingController();
  Timer? _debounce;

  List<Map<String, dynamic>> _issues = [];
  List<Map<String, dynamic>> _states = [];
  String _status = 'all';
  bool _loading = true;
  bool _loadingMore = false;
  Object? _error;
  bool _hasMore = false;
  String? _cursor;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _load({bool append = false, bool silent = false}) async {
    setState(() {
      if (append) {
        _loadingMore = true;
      } else if (!silent) {
        _loading = true;
        _error = null;
      }
    });
    try {
      final res = await ApiClient.instance.linearIssues(
        status: _status,
        search: _search.text.trim(),
        after: append ? _cursor : null,
      );
      if (mounted) {
        final newIssues = ((res['issues'] as List?) ?? const [])
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        setState(() {
          _issues = append ? [..._issues, ...newIssues] : newIssues;
          _states = ((res['states'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _hasMore = res['hasNextPage'] == true;
          _cursor = res['endCursor'];
          _loading = false;
          _loadingMore = false;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          if (append) {
            Toast.error(context, err.toString());
          } else {
            _error = err;
          }
          _loading = false;
          _loadingMore = false;
        });
      }
    }
  }

  void _onSearchChanged(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), _load);
  }

  void _clearSearch() {
    _search.clear();
    _load();
  }

  Future<void> _openIssue(Map<String, dynamic> issue) async {
    final updated = await showAppSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _IssueSheet(issue: issue, states: _states),
    );
    if (updated == true && mounted) _load(silent: true);
  }

  void _openLinear() => launchUrl(
    Uri.parse('https://linear.app/withmeteoric'),
    mode: LaunchMode.externalApplication,
  );

  @override
  Widget build(BuildContext context) {
    return UnfocusOnTap(
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: 64,
          titleSpacing: Navigator.of(context).canPop() ? 0 : 16,
          title: const ScreenTitle('Issues'),
          actions: [
            MoreMenu(
              actions: [
                MenuAction(
                  'Open Linear',
                  LucideIcons.external_link,
                  _openLinear,
                ),
                MenuAction('Refresh', LucideIcons.refresh_cw, _load),
              ],
            ),
            const SizedBox(width: 4),
          ],
        ),
        body: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
              child: SearchField(
                controller: _search,
                hint: 'Search issues',
                onChanged: _onSearchChanged,
                onClear: _clearSearch,
              ),
            ),
            ChipRow(
              children: [
                for (final (value, label) in _stateFilters)
                  AppChip(
                    label: label,
                    selected: _status == value,
                    onTap: () {
                      setState(() => _status = value);
                      _load();
                    },
                  ),
              ],
            ),
            const SizedBox(height: 12),
            Expanded(child: _buildList()),
          ],
        ),
      ),
    );
  }

  Widget _buildList() {
    if (_loading && _issues.isEmpty) return const SkeletonList();
    if (_error != null) return ErrorStateView(error: _error, onRetry: _load);
    if (_issues.isEmpty) {
      final filtered = _status != 'all' || _search.text.trim().isNotEmpty;
      return EmptyState(
        title: filtered ? 'No issues match' : 'No issues',
        message: filtered
            ? 'Nothing matches this state or search.'
            : 'Reported bugs and feedback show up here.',
        icon: filtered ? LucideIcons.funnel_x : LucideIcons.bug,
      );
    }

    return RefreshIndicator(
      onRefresh: _load,
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        children: [
          ListGroup(
            children: [
              for (final issue in _issues)
                _IssueRow(issue: issue, onTap: () => _openIssue(issue)),
            ],
          ),
          if (_hasMore)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Center(
                child: _loadingMore
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : TextButton(
                        onPressed: () => _load(append: true),
                        child: const Text('Load more'),
                      ),
              ),
            ),
        ],
      ),
    );
  }
}

class _IssueRow extends StatelessWidget {
  const _IssueRow({required this.issue, required this.onTap});

  final Map<String, dynamic> issue;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final (icon, color, pLabel) = _priority(issue['priority'] as int?);
    final state = '${issue['state'] ?? ''}';
    final meta = [
      '${issue['identifier'] ?? ''}',
      if (issue['assignee'] != null) '${issue['assignee']}',
      if (issue['updatedAt'] != null)
        Fmt.timeAgo(issue['updatedAt'] as String?),
    ].where((e) => e.isNotEmpty).join(' · ');

    return ListRow(
      semanticLabel: '${issue['title']}, $state, $pLabel',
      onTap: onTap,
      leading: SizedBox(
        width: 36,
        height: 36,
        child: Tooltip(
          message: pLabel,
          child: Icon(icon, size: 19, color: color),
        ),
      ),
      title: '${issue['title'] ?? ''}',
      titleMaxLines: 2,
      subtitle: meta,
      trailing: state.isEmpty
          ? null
          : StatusBadge(
              meta: StatusMeta(state, _hex(issue['stateColor'] as String?)),
            ),
    );
  }
}

/// Change state / priority and leave an optional comment.
class _IssueSheet extends StatefulWidget {
  const _IssueSheet({required this.issue, required this.states});

  final Map<String, dynamic> issue;
  final List<Map<String, dynamic>> states;

  @override
  State<_IssueSheet> createState() => _IssueSheetState();
}

class _IssueSheetState extends State<_IssueSheet> {
  late String _selectedState = widget.issue['state'] ?? '';
  late int? _selectedPriority = widget.issue['priority'] as int?;
  final _commentController = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final stateMatch = widget.states.firstWhere(
        (s) => s['name'] == _selectedState,
        orElse: () => {},
      );
      await ApiClient.instance.linearIssueUpdate({
        'action': 'update',
        'issueId': widget.issue['id'],
        'stateId': stateMatch['id'],
        'priority': _selectedPriority,
        'comment': _commentController.text.trim().isEmpty
            ? null
            : _commentController.text.trim(),
      });
      if (mounted) {
        Toast.success(context, 'Issue updated');
        Navigator.of(context).pop(true);
      }
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  TextStyle get _label => TextStyle(
    color: AppColors.textMuted,
    fontSize: 13,
    fontWeight: FontWeight.w700,
    fontFamily: 'Satoshi',
  );

  @override
  Widget build(BuildContext context) {
    final issue = widget.issue;
    final labels = (issue['labels'] as List?)?.cast<String>() ?? const [];
    final url = '${issue['url'] ?? ''}';

    return SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SheetGrabber(),
            Row(
              children: [
                Text(
                  '${issue['identifier'] ?? ''}',
                  style: TextStyle(
                    color: AppColors.textFaint,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    fontFamily: 'Satoshi',
                  ),
                ),
                const Spacer(),
                if (url.isNotEmpty)
                  TextButton.icon(
                    onPressed: () => launchUrl(
                      Uri.parse(url),
                      mode: LaunchMode.externalApplication,
                    ),
                    icon: const Icon(LucideIcons.external_link, size: 15),
                    label: const Text('Open in Linear'),
                  ),
              ],
            ),
            Text(
              '${issue['title'] ?? ''}',
              style: TextStyle(
                color: AppColors.text,
                fontSize: 19,
                height: 1.3,
                fontWeight: FontWeight.w600,
                fontFamily: 'Clash Display',
              ),
            ),
            if (issue['assignee'] != null || labels.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                [
                  if (issue['assignee'] != null) '${issue['assignee']}',
                  ...labels,
                ].join(' · '),
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 12.5,
                  fontFamily: 'Satoshi',
                ),
              ),
            ],
            const SizedBox(height: 20),
            Text('State', style: _label),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final s in widget.states)
                  SizedBox(
                    height: 34,
                    child: AppChip(
                      label: '${s['name']}',
                      selected: _selectedState == s['name'],
                      onTap: () =>
                          setState(() => _selectedState = '${s['name']}'),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 18),
            Text('Priority', style: _label),
            const SizedBox(height: 8),
            SegmentedPicker(
              options: const [
                MapEntry('0', 'None'),
                MapEntry('1', 'Urgent'),
                MapEntry('2', 'High'),
                MapEntry('3', 'Medium'),
                MapEntry('4', 'Low'),
              ],
              value: '${_selectedPriority ?? 0}',
              onChanged: (v) => setState(() {
                final p = int.parse(v);
                _selectedPriority = p == 0 ? null : p;
              }),
            ),
            const SizedBox(height: 18),
            Text('Comment', style: _label),
            const SizedBox(height: 8),
            TextField(
              controller: _commentController,
              minLines: 2,
              maxLines: 5,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                hintText: 'Optional. Posted to the issue in Linear.',
              ),
            ),
            const SizedBox(height: 20),
            AccentButton(
              onPressed: _saving ? null : _save,
              child: _saving
                  ? SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AppColors.onAccent,
                      ),
                    )
                  : const Text('Update issue'),
            ),
          ],
        ),
      ),
    );
  }
}
