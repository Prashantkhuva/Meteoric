import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/formatters.dart';
import '../../core/notification_state.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../features/bookings/bookings_screen.dart';
import '../../features/clients/client_detail_screen.dart';
import '../../features/invoices/invoice_detail_screen.dart';
import '../../features/home/home_tab.dart';
import '../../features/leads/lead_detail_screen.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/error_views.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  final _state = NotificationState.instance;
  bool _markingAll = false;

  @override
  void initState() {
    super.initState();
    _state.addListener(_onChange);
    // Show the cached list at once and refresh behind it.
    _state.refresh(alert: false);
  }

  @override
  void dispose() {
    _state.removeListener(_onChange);
    super.dispose();
  }

  void _onChange() {
    if (mounted) setState(() {});
  }

  List<Map<String, dynamic>> get _items => _state.items;

  Future<void> _markAllRead() async {
    if (_markingAll) return;
    setState(() => _markingAll = true);
    try {
      await _state.markAllRead();
    } catch (_) {
      if (mounted) {
        Toast.error(context, "Couldn't mark all as read. Try again.");
      }
    } finally {
      if (mounted) setState(() => _markingAll = false);
    }
  }

  void _open(Map<String, dynamic> item) {
    final entityId = item['entity_id'] is num
        ? (item['entity_id'] as num).toInt()
        : null;
    final type = '${item['type'] ?? ''}';

    _state.markRead(item).catchError((_) {
      if (mounted) Toast.error(context, "Couldn't mark as read.");
    });

    switch (type) {
      case 'new_lead':
        homeTab.value = 1;
        Navigator.of(context).popUntil((r) => r.isFirst);
      case 'new_booking':
        Navigator.of(context)
            .push(MaterialPageRoute(builder: (_) => const BookingsScreen()));
      case 'payment_received' || 'invoice_overdue':
        _openInvoice(entityId);
      case 'lead_follow_up':
        _openLead(entityId);
      case 'contract_unsigned' || 'contract_countersign':
        // The client screen shows the journey and the next step.
        if (entityId != null) {
          Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => ClientDetailScreen(client: {'id': entityId}),
            ),
          );
        }
    }
  }

  Future<void> _openLead(int? leadId) async {
    if (leadId == null) return;
    try {
      final res = await ApiClient.instance.leadGet(leadId);
      final lead = res['data'];
      if (lead is Map && mounted) {
        await Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) =>
                LeadDetailScreen(lead: lead.cast<String, dynamic>()),
          ),
        );
      } else if (mounted) {
        Toast.error(context, 'This lead no longer exists.');
      }
    } catch (_) {
      if (mounted) Toast.error(context, "Couldn't open the lead.");
    }
  }

  Future<void> _openInvoice(int? invoiceId) async {
    if (invoiceId == null) return;
    try {
      final res = await ApiClient.instance.invoiceGet(invoiceId);
      final invoice = res['data'];
      if (invoice is Map && mounted) {
        await Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) =>
                InvoiceDetailScreen(invoice: invoice.cast<String, dynamic>()),
          ),
        );
      } else if (mounted) {
        Toast.error(context, 'This invoice no longer exists.');
      }
    } catch (_) {
      if (mounted) Toast.error(context, "Couldn't open the invoice.");
    }
  }

  // ── Grouping ─────────────────────────────────────────────────────────────

  static String _groupOf(String? iso) {
    final d = DateTime.tryParse(iso ?? '')?.toLocal();
    if (d == null) return 'Earlier';
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final day = DateTime(d.year, d.month, d.day);
    final diff = today.difference(day).inDays;
    if (diff <= 0) return 'Today';
    if (diff == 1) return 'Yesterday';
    return 'Earlier';
  }

  Map<String, List<Map<String, dynamic>>> get _grouped {
    final map = <String, List<Map<String, dynamic>>>{};
    for (final item in _items) {
      map.putIfAbsent(_groupOf('${item['created_at']}'), () => []).add(item);
    }
    return map;
  }

  int get _unread => _state.unread;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 64,
        titleSpacing: Navigator.of(context).canPop() ? 0 : 16,
        title: ScreenTitle(
          'Notifications',
          count: !_state.loaded || _unread == 0 ? null : _unread,
        ),
        actions: [
          if (_unread > 0)
            TextButton(
              onPressed: _markingAll
                  ? null
                  : () {
                      Haptic.tap();
                      _markAllRead();
                    },
              child: Text(_markingAll ? 'Marking…' : 'Mark all read'),
            ),
          const SizedBox(width: 8),
        ],
      ),
      body: _state.error != null
          ? ErrorStateView(error: _state.error, onRetry: _state.refresh)
          : !_state.loaded
          ? const SkeletonList()
          : RefreshIndicator(
              onRefresh: () => _state.refresh(alert: false),
              color: AppColors.accent,
              backgroundColor: AppColors.card,
              child: _buildList(),
            ),
    );
  }

  Widget _buildList() {
    if (_items.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: const [
          SizedBox(height: 80),
          EmptyState(
            title: 'You are all caught up',
            message: 'New leads, bookings and payments show up here.',
            icon: LucideIcons.bell,
          ),
        ],
      );
    }

    final groups = _grouped;
    final rows = <Widget>[];
    for (final g in const ['Today', 'Yesterday', 'Earlier']) {
      final items = groups[g];
      if (items == null || items.isEmpty) continue;
      rows
        ..add(SectionHead(g))
        ..add(
          ListGroup(
            children: [
              for (final item in items)
                _NotificationRow(item: item, onTap: () => _open(item)),
            ],
          ),
        );
    }

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: rows,
    );
  }
}

class _NotificationRow extends StatelessWidget {
  const _NotificationRow({required this.item, required this.onTap});

  final Map<String, dynamic> item;
  final VoidCallback onTap;

  (IconData, Color) get _kind => switch ('${item['type']}') {
    'new_lead' => (LucideIcons.user_plus, AppColors.sky),
    'new_booking' => (LucideIcons.calendar, AppColors.violet),
    'payment_received' => (LucideIcons.banknote, AppColors.emerald),
    'invoice_overdue' => (LucideIcons.clock_alert, AppColors.red),
    'lead_follow_up' => (LucideIcons.phone_call, AppColors.amber),
    'contract_unsigned' => (LucideIcons.pencil, AppColors.amber),
    'contract_countersign' => (LucideIcons.pencil, AppColors.sky),
    _ => (LucideIcons.bell, AppColors.textMuted),
  };

  @override
  Widget build(BuildContext context) {
    final unread = item['is_read'] == false;
    final (icon, color) = _kind;
    final body = '${item['body'] ?? ''}';

    return Semantics(
      button: true,
      label: '${unread ? 'Unread: ' : ''}${item['title'] ?? ''}',
      child: Material(
        color: unread ? AppColors.tint : Colors.transparent,
        child: InkWell(
          onTap: () {
            Haptic.tap();
            onTap();
          },
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 14, 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 38,
                  height: 38,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(icon, size: 18, color: color),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${item['title'] ?? '—'}',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppColors.text,
                          fontSize: 14,
                          fontWeight: unread
                              ? FontWeight.w700
                              : FontWeight.w500,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                      if (body.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 2),
                          child: Text(
                            body,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppColors.textMuted,
                              fontSize: 12.5,
                              fontFamily: 'Satoshi',
                            ),
                          ),
                        ),
                      const SizedBox(height: 4),
                      Text(
                        Fmt.timeAgo('${item['created_at']}'),
                        style: TextStyle(
                          color: AppColors.textFaint,
                          fontSize: 11.5,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ],
                  ),
                ),
                if (unread)
                  Container(
                    width: 8,
                    height: 8,
                    margin: const EdgeInsets.only(left: 8, top: 6),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: AppColors.accent,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
