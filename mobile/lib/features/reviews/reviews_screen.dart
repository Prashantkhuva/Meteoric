import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/formatters.dart';
import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/list_page.dart';

class ReviewsScreen extends StatefulWidget {
  const ReviewsScreen({super.key});

  @override
  State<ReviewsScreen> createState() => _ReviewsScreenState();
}

class _ReviewsScreenState extends State<ReviewsScreen> {
  late final _list = PagedList(cacheKey: 'reviews_', fetch: _fetch);

  /// The review whose change is being saved.
  int? _saving;

  /// The server orders by column and direction, not by preset name.
  Future<Json> _fetch(Json params) {
    final (col, dir) = switch (params['sort']) {
      'oldest' => ('created_at', 'asc'),
      'rating' => ('rating', 'desc'),
      _ => ('created_at', 'desc'),
    };
    return ApiClient.instance.reviewsList({
      ...params..remove('sort'),
      'col': col,
      'dir': dir,
    });
  }

  @override
  void dispose() {
    _list.dispose();
    super.dispose();
  }

  Future<void> _save(
    int id,
    String done,
    Future<Object?> Function() run,
  ) async {
    if (_saving != null) return;
    setState(() => _saving = id);
    try {
      await run();
      if (mounted) Toast.success(context, done);
    } catch (err) {
      if (mounted) Toast.error(context, '$err');
    } finally {
      if (mounted) setState(() => _saving = null);
    }
  }

  void _status(int id, String status) => _save(id, switch (status) {
    'approved' => 'Review approved',
    'rejected' => 'Review rejected',
    _ => 'Review set to pending',
  }, () => ApiClient.instance.reviewStatus(id, status));

  Future<void> _delete(int id) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete this review?',
      message: 'It will be removed from the site. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      icon: LucideIcons.trash,
    );
    if (ok) {
      await _save(
        id,
        'Review deleted',
        () => ApiClient.instance.reviewDelete(id),
      );
    }
  }

  @override
  Widget build(BuildContext context) => ListPage(
    list: _list,
    title: 'Reviews',
    noun: 'reviews',
    searchHint: 'Name, email or company',
    filters: const [
      FilterGroup(
        key: 'status',
        label: 'Status',
        options: [
          MapEntry('pending', 'Pending'),
          MapEntry('approved', 'Approved'),
          MapEntry('rejected', 'Rejected'),
        ],
      ),
      FilterGroup(
        key: 'sort',
        label: 'Sort',
        options: [
          MapEntry('newest', 'Newest'),
          MapEntry('oldest', 'Oldest'),
          MapEntry('rating', 'Rating'),
        ],
      ),
    ],
    body: (rows, row) => [
      SliverList.separated(
        itemCount: rows.length,
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (_, i) => EntranceFade(index: i, child: row(rows[i])),
      ),
    ],
    row: (review, _) {
      final id = PagedList.idOf(review);
      final verified = review['is_verified'] == true;
      return ReviewCard(
        review: review,
        busy: _saving == id,
        onStatus: (s) => _status(id, s),
        onVerified: () => _save(
          id,
          verified ? 'Verified mark removed' : 'Marked verified',
          () => ApiClient.instance.reviewVerified(id, !verified),
        ),
        onDelete: () => _delete(id),
      );
    },
    onOpen: (_) {},
    emptyTitle: 'No reviews yet',
    emptyMessage: 'Reviews clients leave on the site land here to approve.',
    emptyIcon: LucideIcons.star,
  );
}

/// A review on a card in the client's colour.
class ReviewCard extends StatelessWidget {
  const ReviewCard({
    super.key,
    required this.review,
    required this.busy,
    required this.onStatus,
    required this.onVerified,
    required this.onDelete,
  });

  final Json review;
  final bool busy;
  final ValueChanged<String> onStatus;
  final VoidCallback onVerified;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final name = '${review['name'] ?? 'No name'}';
    final company = '${review['company'] ?? ''}'.trim();
    final colour = ClientColor.of(company.isEmpty ? name : company);
    final rating = (review['rating'] as num?)?.toInt() ?? 0;
    final verified = review['is_verified'] == true;
    final status = '${review['status'] ?? 'pending'}';
    final content = '${review['content'] ?? ''}'.trim();
    final small = TextStyle(color: colour.ink, fontSize: 13.5);

    return Container(
      padding: const EdgeInsets.fromLTRB(20, 10, 10, 20),
      decoration: BoxDecoration(
        color: colour.fill,
        borderRadius: BorderRadius.circular(26),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Semantics(
                label: '$rating out of 5 stars',
                child: Row(
                  children: [
                    for (var s = 1; s <= 5; s++)
                      Icon(
                        // Filled glyph: an outline star reads as "unrated".
                        Icons.star_rounded,
                        size: 19,
                        color: colour.ink.withValues(
                          alpha: s <= rating ? 1 : 0.25,
                        ),
                      ),
                  ],
                ),
              ),
              const Spacer(),
              Text(switch (status) {
                'approved' => 'Approved',
                'rejected' => 'Rejected',
                _ => 'Pending',
              }, style: small.copyWith(fontWeight: FontWeight.w500)),
              MoreMenu(
                color: colour.ink,
                actions: [
                  MenuAction(
                    verified ? 'Remove verified' : 'Mark verified',
                    LucideIcons.badge_check,
                    onVerified,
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
          if (content.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(0, 6, 10, 18),
              child: Text(
                content,
                style: TextStyle(
                  color: colour.ink,
                  fontSize: 20,
                  height: 1.25,
                  letterSpacing: -0.4,
                ),
              ),
            ),
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: Row(
              children: [
                Flexible(
                  child: Text(
                    name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: small.copyWith(
                      fontSize: 15,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
                if (verified) ...[
                  const SizedBox(width: 5),
                  Tooltip(
                    message: 'Verified',
                    child: Icon(
                      LucideIcons.badge_check,
                      size: 16,
                      color: colour.ink,
                    ),
                  ),
                ],
              ],
            ),
          ),
          Text(
            [
              if (company.isNotEmpty) company,
              Fmt.timeAgo(review['created_at'] as String?),
            ].join(', '),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: small,
          ),
          if (status == 'pending')
            Padding(
              padding: const EdgeInsets.fromLTRB(0, 18, 10, 0),
              child: Row(
                children: [
                  Expanded(
                    child: _InkButton(
                      label: 'Reject',
                      colour: colour,
                      onPressed: busy ? null : () => onStatus('rejected'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _InkButton(
                      label: 'Approve',
                      colour: colour,
                      filled: true,
                      busy: busy,
                      onPressed: busy ? null : () => onStatus('approved'),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _InkButton extends StatelessWidget {
  const _InkButton({
    required this.label,
    required this.colour,
    required this.onPressed,
    this.filled = false,
    this.busy = false,
  });

  final String label;
  final ClientColor colour;
  final VoidCallback? onPressed;
  final bool filled;
  final bool busy;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Pressable(
      onPressed: onPressed,
      child: Container(
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: filled ? colour.ink : colour.ink.withValues(alpha: 0.12),
          borderRadius: AppRadius.pillAll,
        ),
        child: DefaultTextStyle.merge(
          style: TextStyle(
            color: filled ? colour.fill : colour.ink,
            fontSize: 14.5,
            fontWeight: FontWeight.w500,
          ),
          child: BusySwap(busy: busy, child: Text(label)),
        ),
      ),
    ),
  );
}
