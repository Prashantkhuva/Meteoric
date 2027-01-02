import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/native.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/brand_logo.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/detail_kit.dart';
import '../../shared/widgets/document_share.dart';
import '../../shared/widgets/filter_bar.dart' show SheetGrabber;
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/share_sheet.dart';
import '../../shared/widgets/slide_to_confirm.dart';
import '../../shared/widgets/status_flow.dart';
import '../../shared/widgets/rolling_number.dart';
import 'invoice_form_screen.dart';
import 'invoice_preview_screen.dart';
import 'invoices_screen.dart' show invoiceDueLabel;

class InvoiceDetailScreen extends StatefulWidget {
  const InvoiceDetailScreen({super.key, required this.invoice});

  final Map<String, dynamic> invoice;

  @override
  State<InvoiceDetailScreen> createState() => _InvoiceDetailScreenState();
}

class _InvoiceDetailScreenState extends State<InvoiceDetailScreen> {
  late Map<String, dynamic> _invoice;
  bool _busy = false;
  bool _changed = false;

  /// Paid on this screen just now: the stamp lands instead of being there.
  bool _justPaid = false;

  /// Changes to rebuild the slider at its start after a failed attempt.
  int _slide = 0;

  @override
  void initState() {
    super.initState();
    _invoice = widget.invoice;
  }

  Map<String, dynamic>? get _client {
    final client = _invoice['client'];
    return client is Map ? client.cast<String, dynamic>() : null;
  }

  double get _subtotal {
    final items = parseJsonList(_invoice['items']);
    if (items.isEmpty) return 0;
    return items.fold<double>(0, (sum, item) {
      final qty = (item['quantity'] as num?)?.toDouble() ?? 1;
      final rate = (item['rate'] as num?)?.toDouble() ?? 0;
      return sum + qty * rate;
    });
  }

  double get _total => _subtotal + ((_invoice['tax'] as num?)?.toDouble() ?? 0);

  List<Map<String, dynamic>> get _payments => [
    for (final p in (_invoice['payments'] as List?) ?? const [])
      if (p is Map) p.cast<String, dynamic>(),
  ];

  double get _received => (_invoice['received'] as num?)?.toDouble() ?? 0;

  /// Still owed. Older servers send no balance, so the total stands in.
  double get _balance => (_invoice['balance'] as num?)?.toDouble() ?? _total;

  String get _currency => (_invoice['currency'] ?? 'USD') as String;

  String _money(num? value) => Fmt.money(value, currency: _currency);

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      await ApiClient.instance.invoiceSend((_invoice['id'] as num).toInt());
      if (!mounted) return;
      setState(() {
        if (_invoice['status'] != 'partial') {
          _invoice = {..._invoice, 'status': 'sent'};
        }
        _changed = true;
      });
      _snack('Invoice sent by email');
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Installment: amount in, server checks it against the balance.
  Future<void> _recordPayment() async {
    final id = (_invoice['id'] as num?)?.toInt();
    if (id == null) return;
    final ctrl = TextEditingController(text: _balance.toStringAsFixed(2));
    final today = DateUtils.dateOnly(DateTime.now());
    var paidOn = today;
    final amount = await showAppSheet<double>(
      context: context,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SheetGrabber(),
            const SizedBox(height: 12),
            Text(
              'Part payment',
              style: AppText.display(
                TextStyle(
                  color: AppColors.text,
                  fontSize: 26,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              _received > 0
                  ? '${_money(_balance)} is left of ${_money(_total)}.'
                  : 'The invoice is for ${_money(_total)}.',
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 13,
                fontFamily: 'Bricolage',
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: ctrl,
              autofocus: true,
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              decoration: const InputDecoration(labelText: 'Amount received'),
            ),
            const SizedBox(height: 8),
            StatefulBuilder(
              builder: (ctx, setSheet) => TextButton.icon(
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.textMuted,
                  minimumSize: const Size(0, 44),
                ),
                icon: const Icon(LucideIcons.calendar, size: 18),
                label: Text(
                  paidOn == today
                      ? 'Received today'
                      : 'Received on ${Fmt.date(_isoDay(paidOn))}',
                ),
                onPressed: () async {
                  final picked = await showDatePicker(
                    context: ctx,
                    initialDate: paidOn,
                    firstDate: DateTime(2020),
                    lastDate: today,
                  );
                  if (picked != null) setSheet(() => paidOn = picked);
                },
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () => Navigator.pop(
                  ctx,
                  double.tryParse(ctrl.text.replaceAll(',', '').trim()),
                ),
                child: const Text('Record'),
              ),
            ),
          ],
        ),
      ),
    );
    ctrl.dispose();
    if (amount == null || amount <= 0 || !mounted) return;
    setState(() => _busy = true);
    try {
      final res = await ApiClient.instance.invoiceRecordPayment(
        id,
        amount,
        paidAt: paidOn == today ? null : _isoDay(paidOn),
      );
      if (res['error'] != null) {
        _snack('${res['error']}', isError: true);
        return;
      }
      final status = '${res['status'] ?? 'paid'}';
      final balance = (res['balance'] as num?)?.toDouble();
      if (!mounted) return;
      setState(() {
        _invoice = {..._invoice, 'status': status};
        _changed = true;
        _justPaid = status == 'paid';
      });
      await _reload();
      _snack(
        status == 'paid'
            ? 'Paid in full. Project completed.'
            : 'Recorded. ${_money(balance)} left to pay.',
      );
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  static String _isoDay(DateTime d) => d.toIso8601String().substring(0, 10);

  Future<void> _removePayment(Map<String, dynamic> payment) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Remove this payment?',
      message:
          '${_money(payment['amount'] as num?)} is owed again. The client is '
          'not told, and a completed project stays completed.',
      confirmLabel: 'Remove',
      destructive: true,
    );
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    try {
      final res = await ApiClient.instance.invoicePaymentDelete(
        (payment['id'] as num).toInt(),
      );
      if (!mounted) return;
      if (res['error'] != null) {
        _snack('${res['error']}', isError: true);
        return;
      }
      _changed = true;
      await _reload();
      if (mounted) _snack('Payment removed');
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _markPaid() async {
    setState(() => _busy = true);
    try {
      final res = await ApiClient.instance.invoiceMarkPaid(
        (_invoice['id'] as num).toInt(),
        DateTime.now().toIso8601String(),
      );
      if (!mounted) return;
      setState(() {
        _invoice = {
          ..._invoice,
          'status': 'paid',
          'paid_at': DateTime.now().toIso8601String(),
        };
        _changed = true;
        _justPaid = true;
      });
      _snack('Invoice marked as paid');
      _reload();
      final wa = res['whatsappUrl'];
      if (wa is String && wa.isNotEmpty) Native.openUrl(wa);
    } catch (err) {
      if (mounted) {
        _snack(err.toString(), isError: true);
        setState(() => _slide++);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resendReceipt() async {
    setState(() => _busy = true);
    try {
      final res = await ApiClient.instance.invoiceConfirmation(
        (_invoice['id'] as num).toInt(),
      );
      if (!mounted) return;
      _snack('Payment confirmation sent');
      final wa = res['whatsappUrl'];
      if (wa is String && wa.isNotEmpty) Native.openUrl(wa);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changeStatus(String status) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await ApiClient.instance.invoiceStatus(
        (_invoice['id'] as num).toInt(),
        status,
      );
      if (!mounted) return;
      setState(() {
        _invoice = {..._invoice, 'status': status};
        _changed = true;
      });
      _snack('Status updated');
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _share() async {
    try {
      final res = await ApiClient.instance.invoiceShareToken(
        (_invoice['id'] as num).toInt(),
      );
      if (!mounted) return;
      final token = res['token'] as String?;
      if (token == null || token.isEmpty) {
        if (mounted) _snack('Could not create share link', isError: true);
        return;
      }
      final url = '${AppConfig.siteUrl}/share/invoice/$token';
      await showShareSheet(
        context,
        title: _invoice['invoice_number'] ?? 'Invoice',
        url: url,
      );
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    }
  }

  Future<void> _delete() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete invoice?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      icon: LucideIcons.trash,
    );
    if (!ok) return;

    setState(() => _busy = true);
    try {
      await ApiClient.instance.invoiceDelete((_invoice['id'] as num).toInt());
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reload() async {
    try {
      final res = await ApiClient.instance.invoiceGet(
        (_invoice['id'] as num).toInt(),
      );
      if (!mounted) return;
      if (res['data'] is Map) {
        setState(() => _invoice = (res['data'] as Map).cast<String, dynamic>());
      }
    } catch (_) {
      // Keep showing stale row if refetch fails.
    }
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  Future<void> _edit() async {
    final changed = await Navigator.of(context)
        .push<bool>(AppMotion.page(InvoiceFormScreen(invoice: _invoice)));
    if (changed == true && mounted) {
      _changed = true;
      await _reload();
    }
  }

  void _preview() =>
      Navigator.of(context)
          .push(AppMotion.page(InvoicePreviewScreen(invoice: _invoice)));

  void _openStatusSheet() => showStatusSheet(
    context,
    title: 'Change status',
    metaMap: Status.invoices,
    transitions: StatusFlow.invoices,
    current: _invoice['status'] as String?,
    onSelect: _changeStatus,
  );

  int get _invoiceId => (_invoice['id'] as num).toInt();

  String get _docName =>
      '${_invoice['invoice_number'] ?? 'invoice-$_invoiceId'}';

  void _invoicePdf() => shareDocument(
    context,
    type: 'invoice',
    id: _invoiceId,
    fileName: 'meteoric-$_docName',
  );

  // Latest recorded payment; the server picks it when no payment id is given.
  void _receiptPdf() => shareDocument(
    context,
    type: 'receipt',
    id: _invoiceId,
    fileName: 'meteoric-receipt-$_docName',
  );

  Widget? _bottom(Object? status) => switch (status) {
    'draft' => ActionBar(
      children: [
        GhostButton(
          onPressed: _busy ? null : _preview,
          child: const Text('Preview'),
        ),
        AccentButton(
          busy: _busy,
          onPressed: _send,
          child: const Text('Send invoice'),
        ),
      ],
    ),
    'sent' || 'overdue' || 'partial' => ActionBar(
      children: [
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SlideToConfirm(
              key: ValueKey('pay-$_slide'),
              label: 'Slide to mark paid',
              onConfirmed: _markPaid,
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                for (final (label, tap) in [
                  ('Send again', _send),
                  ('Part payment', _recordPayment),
                ])
                  Expanded(
                    child: TextButton(
                      onPressed: _busy ? null : tap,
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.textMuted,
                        minimumSize: const Size(0, 44),
                      ),
                      child: Text(label),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ],
    ),
    'paid' => ActionBar(
      children: [
        GhostButton(
          busy: _busy,
          onPressed: _resendReceipt,
          child: const Text('Send receipt again'),
        ),
      ],
    ),
    _ => null,
  };

  @override
  Widget build(BuildContext context) {
    final status = _invoice['status'];
    final (due, late) = invoiceDueLabel(_invoice);
    final client = '${_client?['name'] ?? ''}'.trim();

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        Navigator.of(context).pop(_changed);
      },
      child: DetailPage(
        actions: [
          BarIcon(
            icon: LucideIcons.share_2,
            tooltip: 'Share',
            onPressed: _busy ? null : _share,
          ),
          MoreMenu(
            actions: [
              MenuAction('Edit', LucideIcons.pencil, _edit),
              MenuAction('Preview', LucideIcons.eye, _preview),
              MenuAction('Invoice PDF', LucideIcons.file_text, _invoicePdf),
              if (status == 'partial' || status == 'paid')
                MenuAction('Receipt PDF', LucideIcons.receipt, _receiptPdf),
              MenuAction(
                'Change status',
                LucideIcons.arrow_right_left,
                _openStatusSheet,
              ),
              MenuAction(
                'Delete invoice',
                LucideIcons.trash,
                _delete,
                destructive: true,
                dividerBefore: true,
              ),
            ],
          ),
        ],
        bottom: _bottom(status),
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  client.isEmpty ? 'No client' : client,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: AppColors.textMuted, fontSize: 15),
                ),
              ),
              const SizedBox(width: 12),
              StatusBadge(meta: Status.get(Status.invoices, status)),
            ],
          ),
          const SizedBox(height: 4),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: RollingNumber(
              _money(_total),
              style: AppText.display(
                TextStyle(color: AppColors.text, fontSize: 50, height: 1.1),
              ),
            ),
          ),
          if (due.isNotEmpty && status != 'draft') ...[
            const SizedBox(height: 4),
            Text(
              due,
              style: TextStyle(
                color: late ? AppColors.red : AppColors.textMuted,
                fontSize: 15,
              ),
            ),
          ],
          const SizedBox(height: 20),
          _Paper(
            invoice: _invoice,
            subtotal: _subtotal,
            total: _total,
            received: status == 'paid' ? 0 : _received,
            money: _money,
            stampLands: _justPaid,
          ),
          if (status == 'sent' || status == 'overdue' || status == 'partial')
            Padding(
              padding: const EdgeInsets.only(top: 18),
              child: SentViewedLine(
                sentAt: _invoice['sent_at'] as String?,
                viewedAt: _invoice['viewed_at'] as String?,
                awaiting: true,
              ),
            ),
          if (_payments.isNotEmpty) ...[
            const SectionHead('Payments', padding: EdgeInsets.only(top: 22)),
            for (final p in _payments)
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _money(p['amount'] as num?),
                          style: AppText.tabular(
                            TextStyle(color: AppColors.text, fontSize: 15),
                          ),
                        ),
                        Text(
                          [
                            Fmt.date(p['paid_at'] as String?),
                            p['method'],
                            p['note'],
                          ].whereType<String>().join(', '),
                          style: TextStyle(
                            color: AppColors.textMuted,
                            fontSize: 13.5,
                          ),
                        ),
                      ],
                    ),
                  ),
                  BarIcon(
                    icon: LucideIcons.trash,
                    tooltip: 'Remove payment',
                    onPressed: _busy ? null : () => _removePayment(p),
                  ),
                ],
              ),
          ],
          const SizedBox(height: 14),
          KvCard(
            rows: [
              (
                'Issued',
                Fmt.date(
                  _invoice['issue_date'] as String? ??
                      _invoice['created_at'] as String?,
                ),
              ),
              ('Email', '${_client?['email'] ?? ''}'),
              ('Phone', '${_client?['phone'] ?? ''}'),
              ('Notes', _invoice['notes'] as String?),
              ('Terms', _invoice['terms'] as String?),
            ],
          ),
        ],
      ),
    );
  }
}

/// The invoice as the sheet of paper the client gets. Always light, in the
/// dark app too.
class _Paper extends StatelessWidget {
  const _Paper({
    required this.invoice,
    required this.subtotal,
    required this.total,
    required this.received,
    required this.money,
    required this.stampLands,
  });

  final Map<String, dynamic> invoice;
  final double subtotal;
  final double total;
  final double received;
  final String Function(num?) money;
  final bool stampLands;

  static const _ink = Color(0xFF111111);
  static const _soft = Color(0xFF5E5E5A);
  static const _line = Color(0x1F111111);

  @override
  Widget build(BuildContext context) {
    final client = invoice['client'] is Map ? invoice['client'] as Map : null;
    final tax = (invoice['tax'] as num?)?.toDouble() ?? 0;
    final due = '${invoice['due_date'] ?? ''}';
    final paid = invoice['status'] == 'paid';
    const soft = TextStyle(color: _soft, fontSize: 13.5);
    const ink = TextStyle(color: _ink, fontSize: 15);
    final bold = ink.copyWith(fontWeight: FontWeight.w500);

    Widget line(String label, String value, {String? sub}) => Container(
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: _line)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: ink),
                if (sub != null) Text(sub, style: soft),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Text(value, style: AppText.tabular(ink)),
        ],
      ),
    );

    return Container(
      padding: const EdgeInsets.fromLTRB(22, 22, 22, 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(26),
      ),
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const CrestMark(size: 34, color: _ink),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      '${invoice['invoice_number'] ?? 'Invoice ${invoice['id']}'}',
                      textAlign: TextAlign.right,
                      style: bold,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 26),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Bill to', style: soft),
                        Text('${client?['name'] ?? 'No client'}', style: bold),
                      ],
                    ),
                  ),
                  if (!paid && due.isNotEmpty)
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        const Text('Due', style: soft),
                        Text(Fmt.date(due), style: bold),
                      ],
                    ),
                ],
              ),
              const SizedBox(height: 20),
              for (final item in parseJsonList(invoice['items']))
                line(
                  '${item['description'] ?? '—'}',
                  money(
                    ((item['rate'] as num?)?.toDouble() ?? 0) *
                        ((item['quantity'] as num?)?.toDouble() ?? 1),
                  ),
                  sub: (item['quantity'] as num? ?? 1) == 1
                      ? null
                      : '${item['quantity']} × ${money(item['rate'] as num? ?? 0)}',
                ),
              if (tax > 0) ...[
                line('Subtotal', money(subtotal)),
                line('Tax', money(tax)),
              ],
              Container(
                padding: const EdgeInsets.symmetric(vertical: 12),
                decoration: const BoxDecoration(
                  border: Border(top: BorderSide(color: _ink, width: 1.5)),
                ),
                child: Row(
                  children: [
                    Text('Total', style: bold),
                    const SizedBox(width: 12),
                    Expanded(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerRight,
                        child: Text(
                          money(total),
                          style: AppText.display(
                            const TextStyle(color: _ink, fontSize: 24),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              if (received > 0) ...[
                line('Received', money(received)),
                line('Still to pay', money(total - received)),
              ],
            ],
          ),
          if (paid)
            Positioned(top: 52, right: 0, child: _PaidStamp(lands: stampLands)),
        ],
      ),
    );
  }
}

/// Green "Paid" stamp, tilted. [lands] makes it drop onto the paper.
class _PaidStamp extends StatelessWidget {
  const _PaidStamp({required this.lands});

  final bool lands;

  static const _green = Color(0xFF1C7A45);

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: lands && !AppMotion.reduce(context) ? 0 : 1, end: 1),
    duration: AppMotion.push,
    curve: AppMotion.out,
    builder: (context, t, child) => Opacity(
      opacity: t.clamp(0, 1),
      child: Transform.rotate(
        angle: -0.157, // 9 degrees
        child: Transform.scale(scale: 2 - t, child: child),
      ),
    ),
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      decoration: BoxDecoration(
        border: Border.all(color: _green, width: 2.5),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(
        'Paid',
        style: AppText.display(
          const TextStyle(color: _green, fontSize: 26),
          tabular: false,
        ).copyWith(fontWeight: FontWeight.w500),
      ),
    ),
  );
}
