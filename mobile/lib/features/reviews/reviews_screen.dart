import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/data_cache.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';

class ReviewsScreen extends StatefulWidget {
  const ReviewsScreen({super.key});

  @override
  State<ReviewsScreen> createState() => _ReviewsScreenState();
}

class _ReviewsScreenState extends State<ReviewsScreen> {
  static const _pageSize = 15;

  List<Map<String, dynamic>> _reviews = [];
  int _total = 0;
  int _page = 1;
  String _status = 'all';
  String _sort = 'newest';
  bool _loading = true;
  bool _busy = false;
  Object? _error;

  final _search = TextEditingController();
  Timer? _debounce;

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

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      // Server expects col/dir ordering params (see resolveOrder in
      // app/admin/actions.js) — map our sort presets onto them.
      final (col, dir) = switch (_sort) {
        'oldest' => ('created_at', 'asc'),
        'rating' => ('rating', 'desc'),
        _ => ('created_at', 'desc'),
      };
      void apply(Map<String, dynamic> res) {
        if (!mounted) return;
        setState(() {
          _reviews = ((res['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _total = (res['total'] as num?)?.toInt() ?? 0;
          _loading = false;
        });
      }

      final (cached, _) = await DataCache.instance.getOrFetch(
        key: 'reviews_${_page}_${_status}_${col}_${dir}_${_search.text.trim()}',
        fetch: () => ApiClient.instance.reviewsList({
          'page': _page,
          'pageSize': _pageSize,
          'search': _search.text.trim(),
          'status': _status,
          'col': col,
          'dir': dir,
        }),
        ttl: const Duration(minutes: 5),
        onRevalidated: apply,
      );
      apply(cached ?? const {});
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  void _onSearchChanged(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      _page = 1;
      _load();
    });
  }

  Future<void> _action(int id, String action, {bool? verified}) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      if (action == 'verified') {
        await ApiClient.instance.reviewVerified(id, verified ?? true);
      } else {
        await ApiClient.instance.reviewStatus(id, action);
      }
      DataCache.instance.invalidatePrefix('reviews_');
      if (!mounted) return;
      _snack(
        action == 'verified'
            ? (verified == true ? 'Marked verified' : 'Marked unverified')
            : switch (action) {
                'approved' => 'Review approved',
                'rejected' => 'Review rejected',
                _ => 'Review set to pending',
              },
      );
      _load();
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete(int id) async {
    if (_busy) return;
    final ok = await showConfirmDialog(
      context,
      title: 'Delete this review?',
      message: 'It will be removed from the site. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      icon: LucideIcons.trash,
    );
    if (!ok) return;
    try {
      await ApiClient.instance.reviewDelete(id);
      if (!mounted) return;
      DataCache.instance.invalidatePrefix('reviews_');
      _snack('Review deleted');
      _load();
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    }
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  @override
  Widget build(BuildContext context) {
    return UnfocusOnTap(
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: 64,
          titleSpacing: 16,
          title: ScreenTitle('Reviews', count: _loading ? null : _total),
          actions: [
            MoreMenu(
              actions: [MenuAction('Refresh', LucideIcons.refresh_cw, _load)],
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
                hint: 'Search name, email, company',
                onChanged: _onSearchChanged,
                onClear: () {
                  _search.clear();
                  _page = 1;
                  _load();
                },
              ),
            ),
            FilterBar(
              title: 'Filter reviews',
              groups: [
                FilterGroup(
                  key: 'status',
                  label: 'Status',
                  options: const [
                    MapEntry('pending', 'Pending'),
                    MapEntry('approved', 'Approved'),
                    MapEntry('rejected', 'Rejected'),
                  ],
                ),
                FilterGroup(
                  key: 'sort',
                  label: 'Sort',
                  options: const [
                    MapEntry('newest', 'Newest'),
                    MapEntry('oldest', 'Oldest'),
                    MapEntry('rating', 'Rating high–low'),
                  ],
                ),
              ],
              values: {'status': _status, 'sort': _sort},
              onChanged: (v) {
                setState(() {
                  _status = v['status'] ?? 'all';
                  _sort = v['sort'] ?? 'newest';
                });
                _page = 1;
                _load();
              },
            ),
            Expanded(child: _buildList()),
          ],
        ),
        bottomNavigationBar: _total > _pageSize
            ? PaginationBar(
                page: _page,
                total: _total,
                pageSize: _pageSize,
                onPageChanged: (p) {
                  setState(() => _page = p);
                  _load();
                },
              )
            : null,
      ),
    );
  }

  Widget _buildList() {
    if (_loading) return const SkeletonList();
    if (_error != null) return ErrorStateView(error: _error, onRetry: _load);
    if (_reviews.isEmpty) {
      final filtered = _status != 'all' || _search.text.trim().isNotEmpty;
      return filtered
          ? EmptyState(
              title: 'No reviews match',
              message: 'Nothing matches these filters or this search.',
              icon: LucideIcons.funnel_x,
              action: 'Clear filters',
              onAction: () {
                _search.clear();
                setState(() => _status = 'all');
                _page = 1;
                _load();
              },
            )
          : const EmptyState(
              title: 'No reviews yet',
              message:
                  'Reviews clients leave on the site land here to approve.',
              icon: LucideIcons.star,
            );
    }

    return RefreshIndicator(
      onRefresh: _load,
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        itemCount: _reviews.length,
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (context, i) {
          final id = (_reviews[i]['id'] as num).toInt();
          return EntranceFade(
            index: i,
            child: _ReviewCard(
              review: _reviews[i],
              busy: _busy,
              onVerified: (v) => _action(id, 'verified', verified: v),
              onStatus: (s) => _action(id, s),
              onDelete: () => _delete(id),
            ),
          );
        },
      ),
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({
    required this.review,
    required this.busy,
    required this.onVerified,
    required this.onStatus,
    required this.onDelete,
  });

  final Map<String, dynamic> review;
  final bool busy;
  final ValueChanged<bool> onVerified;
  final ValueChanged<String> onStatus;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final name = '${review['name'] ?? '—'}';
    final company = '${review['company'] ?? ''}'.trim();
    final rating = (review['rating'] as num?)?.toInt() ?? 0;
    final isVerified = review['is_verified'] == true;
    final status = '${review['status'] ?? 'pending'}';
    final content = '${review['content'] ?? ''}'.trim();

    return Container(
      padding: const EdgeInsets.fromLTRB(16, 14, 6, 16),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.xlAll,
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Avatar(name),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppColors.text,
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              fontFamily: 'Satoshi',
                            ),
                          ),
                        ),
                        if (isVerified) ...[
                          const SizedBox(width: 4),
                          Tooltip(
                            message: 'Verified',
                            child: Icon(
                              LucideIcons.badge_check,
                              size: 15,
                              color: AppColors.accent,
                            ),
                          ),
                        ],
                      ],
                    ),
                    Text(
                      [
                        if (company.isNotEmpty) company,
                        Fmt.timeAgo(review['created_at'] as String?),
                      ].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12.5,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                  ],
                ),
              ),
              MoreMenu(
                actions: [
                  MenuAction(
                    isVerified ? 'Remove verified' : 'Mark verified',
                    LucideIcons.badge_check,
                    () => onVerified(!isVerified),
                  ),
                  if (status != 'approved')
                    MenuAction(
                      'Approve',
                      LucideIcons.check,
                      () => onStatus('approved'),
                    ),
                  if (status != 'rejected')
                    MenuAction(
                      'Reject',
                      LucideIcons.x,
                      () => onStatus('rejected'),
                    ),
                  if (status != 'pending')
                    MenuAction(
                      'Set back to pending',
                      LucideIcons.clock,
                      () => onStatus('pending'),
                    ),
                  MenuAction(
                    'Delete review',
                    LucideIcons.trash,
                    onDelete,
                    destructive: true,
                    dividerBefore: true,
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: Row(
              children: [
                Semantics(
                  label: '$rating out of 5 stars',
                  child: Row(
                    children: [
                      for (var s = 1; s <= 5; s++)
                        Icon(
                          // Filled glyph: an outline star reads as "unrated".
                          Icons.star_rounded,
                          size: 18,
                          color: s <= rating
                              ? AppColors.starGold
                              : AppColors.overlay,
                        ),
                    ],
                  ),
                ),
                const Spacer(),
                StatusBadge(meta: Status.get(Status.reviews, status)),
              ],
            ),
          ),
          if (content.isNotEmpty) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: Text(
                content,
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 14,
                  height: 1.5,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
          ],
          if (status == 'pending') ...[
            const SizedBox(height: 14),
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: Row(
                children: [
                  Expanded(
                    child: SizedBox(
                      height: 42,
                      child: OutlinedButton(
                        onPressed: busy ? null : () => onStatus('rejected'),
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
                      height: 42,
                      child: FilledButton(
                        onPressed: busy ? null : () => onStatus('approved'),
                        style: FilledButton.styleFrom(
                          shape: RoundedRectangleBorder(
                            borderRadius: AppRadius.inputAll,
                          ),
                        ),
                        child: const Text('Approve'),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
