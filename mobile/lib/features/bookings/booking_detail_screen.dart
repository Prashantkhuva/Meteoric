import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/list_kit.dart';
import 'bookings_helpers.dart';

/// Full-screen booking detail — opened from the bookings list/calendar.
/// Returns `true` when the booking was mutated so the caller can refresh.
class BookingDetailScreen extends StatefulWidget {
  const BookingDetailScreen({super.key, required this.booking});

  final Map<String, dynamic> booking;

  @override
  State<BookingDetailScreen> createState() => _BookingDetailScreenState();
}

class _BookingDetailScreenState extends State<BookingDetailScreen> {
  bool _busy = false;

  int? get _bookingId => widget.booking['id'] is num
      ? (widget.booking['id'] as num).toInt()
      : null;

  String get _bookingUid =>
      '${widget.booking['uid'] ?? widget.booking['id'] ?? ''}';

  String get _status =>
      '${widget.booking['status'] ?? 'pending'}'.toLowerCase();

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  Future<void> _run(Future<void> Function() action, String successMsg) async {
    if (_busy) return;
    if (_bookingUid.isEmpty) {
      _snack('Booking id missing — cannot update', isError: true);
      return;
    }
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      _snack(successMsg);
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _setStatus(String status) async {
    if (status == 'rejected') {
      final ok = await showConfirmDialog(
        context,
        title: 'Reject booking?',
        message: 'The guest will be told the slot is declined.',
        confirmLabel: 'Reject',
        destructive: true,
        icon: LucideIcons.calendar_x,
      );
      if (!ok || !mounted) return;
    }
    return _run(
      () => ApiClient.instance.bookingStatus(_bookingUid, status),
      status == 'accepted' ? 'Booking accepted' : 'Booking rejected',
    );
  }

  Future<void> _createLead() {
    final attendee = attendeeOf(widget.booking);
    return _run(
      () => ApiClient.instance.bookingCreateLead({
        'name': attendee['name'] ?? 'Booking guest',
        'email': attendee['email'] ?? '',
        'phone': attendee['phoneNumber'] ?? attendee['phone'] ?? '',
        'bookingId': _bookingId,
      }),
      'Lead created from booking',
    );
  }

  @override
  Widget build(BuildContext context) {
    final booking = widget.booking;
    final attendee = attendeeOf(booking);
    final name = '${attendee['name'] ?? '—'}';
    final email = '${attendee['email'] ?? ''}'.trim();
    final phone = '${attendee['phoneNumber'] ?? attendee['phone'] ?? ''}'
        .trim();
    final start = DateTime.tryParse(
      '${booking['start'] ?? booking['startTime'] ?? ''}',
    )?.toLocal();
    final end = DateTime.tryParse(
      '${booking['end'] ?? booking['endTime'] ?? ''}',
    )?.toLocal();
    final duration =
        (booking['duration'] as num?)?.toInt() ??
        (start != null && end != null ? end.difference(start).inMinutes : null);
    final title = shortTitle(booking['title'] as String?);
    final location = '${booking['location'] ?? ''}'.trim();
    final description = '${booking['description'] ?? ''}'.trim();
    final timezone = '${booking['timeZone'] ?? ''}'.trim();
    final createdAt = booking['createdAt'];
    final canAccept = _status != 'accepted' && _status != 'cancelled';
    final canReject = _status != 'rejected' && _status != 'cancelled';
    final isLink = location.startsWith('http');

    return Scaffold(
      appBar: AppBar(
        title: const Text('Booking'),
        actions: [
          MoreMenu(
            actions: [
              MenuAction('Create lead', LucideIcons.user_plus, _createLead),
            ],
          ),
          const SizedBox(width: 4),
        ],
      ),
      bottomNavigationBar: !canAccept && !canReject
          ? null
          : ActionBar(
              children: [
                if (canReject)
                  GhostButton(
                    height: 50,
                    textColor: AppColors.red,
                    onPressed: _busy ? null : () => _setStatus('rejected'),
                    child: const Text('Reject'),
                  ),
                if (canAccept)
                  AccentButton(
                    height: 50,
                    onPressed: _busy ? null : () => _setStatus('accepted'),
                    child: const Text('Accept'),
                  ),
              ],
            ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        children: [
          // When — the first thing to know.
          Container(
            padding: const EdgeInsets.all(18),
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
                    Expanded(
                      child: Text(
                        title.isEmpty ? 'Booking' : title,
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ),
                    StatusBadge(meta: Status.get(Status.bookings, _status)),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  start == null
                      ? 'No time set'
                      : DateFormat('EEE, d MMM').format(start),
                  style: AppText.display(
                    TextStyle(
                      color: AppColors.text,
                      fontSize: 26,
                      fontWeight: FontWeight.w600,
                    ),
                    tabular: false,
                  ),
                ),
                if (start != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    [
                      end == null
                          ? DateFormat('h:mm a').format(start)
                          : '${DateFormat('h:mm').format(start)} – '
                                '${DateFormat('h:mm a').format(end)}',
                      if (duration != null && duration > 0) '$duration min',
                      if (timezone.isNotEmpty) timezone,
                    ].join(' · '),
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 14,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (location.isNotEmpty) ...[
            const SectionHead('Where'),
            ListGroup(
              children: [
                ListRow(
                  leading: IconTile(
                    isLink ? LucideIcons.video : LucideIcons.map_pin,
                  ),
                  title: location,
                  titleMaxLines: 2,
                ),
              ],
            ),
          ],
          const SectionHead('Who'),
          ListGroup(
            children: [
              ListRow(
                leading: Avatar(name),
                title: name,
                subtitle: [
                  if (email.isNotEmpty) email,
                  if (phone.isNotEmpty) phone,
                ].join(' · '),
              ),
              ListRow(
                leading: IconTile(LucideIcons.user_plus),
                title: 'Create lead from this booking',
                chevron: true,
                onTap: _busy ? null : _createLead,
              ),
            ],
          ),
          if (phone.isNotEmpty || email.isNotEmpty) ...[
            const SizedBox(height: 12),
            ContactButtons(phone: phone, email: email),
          ],
          if (description.isNotEmpty) ...[
            const SectionHead('Notes'),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.card,
                borderRadius: AppRadius.lgAll,
                border: Border.all(color: AppColors.border),
              ),
              child: SelectableText(
                description,
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 14,
                  height: 1.5,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
          ],
          const SectionHead('Reference'),
          KvCard(
            rows: [
              ('UID', '${booking['uid'] ?? '—'}'),
              ('ID', '${_bookingId ?? booking['id'] ?? '—'}'),
              if (createdAt != null) ('Created', Fmt.dateTime('$createdAt')),
            ],
          ),
        ],
      ),
    );
  }
}
