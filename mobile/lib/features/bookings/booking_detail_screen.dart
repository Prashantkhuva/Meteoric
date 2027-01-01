import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/native.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/detail_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../email/compose_email_screen.dart';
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
    final location = '${booking['location'] ?? ''}'.trim();
    final description = '${booking['description'] ?? ''}'.trim();
    final timezone = '${booking['timeZone'] ?? ''}'.trim();
    final createdAt = booking['createdAt'];
    final canAccept = _status != 'accepted' && _status != 'cancelled';
    final canReject = _status != 'rejected' && _status != 'cancelled';
    final isLink = location.startsWith('http');

    final accepted = _status == 'accepted';
    final now = DateTime.now();
    final when = start == null
        ? 'No time set'
        : sameDay(start, now)
        ? 'Today, ${DateFormat('d MMM').format(start)}'
        : sameDay(start, now.add(const Duration(days: 1)))
        ? 'Tomorrow, ${DateFormat('d MMM').format(start)}'
        : DateFormat('EEEE, d MMM').format(start);
    final over = end != null && end.isBefore(now);

    return DetailPage(
      actions: [
        MoreMenu(
          actions: [
            MenuAction('Create lead', LucideIcons.user_plus, _createLead),
            if (accepted && canReject)
              MenuAction(
                'Reject booking',
                LucideIcons.calendar_x,
                () => _setStatus('rejected'),
                destructive: true,
                dividerBefore: true,
              ),
          ],
        ),
      ],
      bottom: accepted
          ? isLink && !over
                ? ActionBar(
                    children: [
                      AccentButton(
                        onPressed: () => Native.openUrl(location),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              LucideIcons.video,
                              size: 18,
                              color: AppColors.onAccent,
                            ),
                            const SizedBox(width: 8),
                            const Text('Join call'),
                          ],
                        ),
                      ),
                    ],
                  )
                : null
          : !canAccept && !canReject
          ? null
          : ActionBar(
              children: [
                if (canReject)
                  GhostButton(
                    onPressed: _busy ? null : () => _setStatus('rejected'),
                    child: const Text('Reject'),
                  ),
                if (canAccept)
                  AccentButton(
                    busy: _busy,
                    onPressed: () => _setStatus('accepted'),
                    child: const Text('Accept'),
                  ),
              ],
            ),
      children: [
        Text(when, style: TextStyle(color: AppColors.textMuted, fontSize: 16)),
        if (start != null) ...[
          const SizedBox(height: 8),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text.rich(
              TextSpan(
                text: DateFormat('h:mm').format(start),
                children: [
                  TextSpan(
                    text: ' ${DateFormat('a').format(start).toLowerCase()}',
                    style: AppText.display(
                      TextStyle(color: AppColors.textMuted, fontSize: 28),
                    ),
                  ),
                ],
              ),
              style: AppText.display(
                TextStyle(color: AppColors.text, fontSize: 84, height: 1.05),
              ),
            ),
          ),
        ],
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: Text(
                eventLine(booking),
                style: TextStyle(color: AppColors.text, fontSize: 15),
              ),
            ),
            const SizedBox(width: 12),
            StatusBadge(meta: Status.get(Status.bookings, _status)),
          ],
        ),
        const SizedBox(height: 26),
        ListGroup(
          children: [
            ListRow(
              leading: Avatar(name),
              title: name,
              subtitle: email.isEmpty ? 'Booked through Cal.com' : email,
            ),
          ],
        ),
        if (phone.isNotEmpty || email.isNotEmpty) ...[
          const SizedBox(height: 8),
          ContactButtons(
            phone: phone,
            email: email,
            onEmail: () =>
                Navigator.of(context)
                    .push(AppMotion.page(ComposeEmailScreen(initialTo: email))),
          ),
        ],
        const SizedBox(height: 14),
        KvCard(
          rows: [
            ('Where', location),
            ('Their time zone', timezone),
            if (createdAt != null) ('Booked on', Fmt.dateTime('$createdAt')),
            ('Reference', '${booking['uid'] ?? _bookingId ?? ''}'),
          ],
        ),
        if (description.isNotEmpty) ...[
          const SizedBox(height: 20),
          NoteCard(label: 'Their note', text: description),
        ],
      ],
    );
  }
}
