import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/native.dart';
import '../../core/razorpay_service.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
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

  @override
  void initState() {
    super.initState();
    _invoice = widget.invoice;
    RazorpayService.instance.init(
      onSuccess: _onPaymentSuccess,
      onError: (msg) {
        if (mounted) {
          setState(() => _busy = false);
          Toast.error(context, msg);
        }
      },
    );
  }

  @override
  void dispose() {
    RazorpayService.instance.dispose();
    super.dispose();
  }

  void _onPaymentSuccess() async {
    await _reload();
    if (mounted) {
      setState(() {
        _invoice = {..._invoice, 'status': 'paid'};
        _changed = true;
        _busy = false;
      });
      Toast.success(context, 'Payment received');
    }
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

  String get _currency => (_invoice['currency'] ?? 'USD') as String;

  String _money(num? value) => Fmt.money(value, currency: _currency);

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      await ApiClient.instance.invoiceSend((_invoice['id'] as num).toInt());
      if (!mounted) return;
      setState(() {
        _invoice = {..._invoice, 'status': 'sent'};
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
    final ctrl = TextEditingController(text: _total.toStringAsFixed(2));
    final amount = await showAppSheet<double>(
      context: context,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          12,
          20,
          20 + MediaQuery.of(ctx).viewInsets.bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SheetGrabber(),
            const SizedBox(height: 12),
            Text(
              'Record payment',
              style: AppText.display(
                TextStyle(
                  color: AppColors.text,
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'Balance ${_money(_total)} until paid in full.',
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 13,
                fontFamily: 'Satoshi',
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
    try {
      final res = await ApiClient.instance.invoiceRecordPayment(id, amount);
      if (res['error'] != null) {
        _snack('${res['error']}', isError: true);
        return;
      }
      final status = '${res['status'] ?? 'paid'}';
      final balance = (res['balance'] as num?)?.toDouble();
      setState(() => _invoice = {..._invoice, 'status': status});
      _snack(
        status == 'paid'
            ? 'Paid in full · project completed'
            : 'Recorded · balance ${_money(balance)}',
      );
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    }
  }

  Future<void> _markPaid() async {
    final client = '${_client?['name'] ?? ''}'.trim();
    final number = '${_invoice['invoice_number'] ?? ''}'.trim();
    final ok = await showSlideConfirm(
      context,
      title: 'Mark ${_money(_total)} as paid?',
      message: [
        [client, number].where((e) => e.isNotEmpty).join(' · '),
        'Status moves to Paid.',
      ].where((e) => e.isNotEmpty).join('\n'),
      label: 'Slide to mark paid',
    );
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    try {
      final res = await ApiClient.instance.invoiceMarkPaid(
        (_invoice['id'] as num).toInt(),
        DateTime.now().toIso8601String(),
      );
      if (!mounted) return;
      setState(() {
        _invoice = {..._invoice, 'status': 'paid'};
        _changed = true;
      });
      _snack('Invoice marked as paid');
      final wa = res['whatsappUrl'];
      if (wa is String && wa.isNotEmpty) Native.openUrl(wa);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _payNow() {
    if (!mounted) return;
    setState(() => _busy = true);

    final client = _client;
    final total = (_invoice['total'] as num?) ?? _total;

    RazorpayService.instance.pay(
      context: context,
      invoiceId: (_invoice['id'] as num).toInt(),
      invoiceNumber: _invoice['invoice_number'] ?? '',
      amount: total,
      currency: _currency,
      customerName: client?['name'] ?? '',
      customerEmail: client?['email'],
      customerPhone: client?['phone'],
    );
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
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => InvoiceFormScreen(invoice: _invoice)),
    );
    if (changed == true && mounted) {
      _changed = true;
      await _reload();
    }
  }

  void _preview() => Navigator.of(context).push(
    MaterialPageRoute(builder: (_) => InvoicePreviewScreen(invoice: _invoice)),
  );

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

  Widget _barButton(
    String label,
    IconData icon,
    VoidCallback onPressed, {
    bool primary = false,
  }) {
    final row = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          icon,
          size: 17,
          color: primary ? AppColors.onAccent : AppColors.text,
        ),
        const SizedBox(width: 8),
        Text(label),
      ],
    );
    return primary
        ? AccentButton(
            height: 50,
            onPressed: _busy ? null : onPressed,
            child: row,
          )
        : GhostButton(
            height: 50,
            onPressed: _busy ? null : onPressed,
            child: row,
          );
  }

  @override
  Widget build(BuildContext context) {
    final client = _client;
    final status = _invoice['status'];
    final (due, late) = invoiceDueLabel(_invoice);
    final dueDate = _invoice['due_date'] as String?;
    final payable =
        status == 'sent' || status == 'overdue' || status == 'partial';
    final tax = (_invoice['tax'] as num?)?.toDouble() ?? 0;
    final items = parseJsonList(_invoice['items']);
    TextStyle sat(
      double size, {
      Color? color,
      FontWeight w = FontWeight.w500,
    }) => TextStyle(
      color: color ?? AppColors.text,
      fontSize: size,
      fontWeight: w,
      fontFamily: 'Satoshi',
    );
    Widget line(String k, String v, {String? sub, bool strong = false}) =>
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      k,
                      style: sat(
                        14,
                        color: strong ? AppColors.text : AppColors.textMuted,
                        w: strong ? FontWeight.w700 : FontWeight.w500,
                      ),
                    ),
                    if (sub != null)
                      Text(sub, style: sat(12, color: AppColors.textFaint)),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Text(
                v,
                style: strong
                    ? AppText.display(
                        TextStyle(
                          color: AppColors.text,
                          fontSize: 17,
                          fontWeight: FontWeight.w600,
                        ),
                      )
                    : sat(14, w: FontWeight.w700),
              ),
            ],
          ),
        );

    final List<Widget> bar = switch (status) {
      'draft' => [
        _barButton('Preview', LucideIcons.eye, _preview),
        _barButton('Send', LucideIcons.send, _send, primary: true),
      ],
      'sent' || 'overdue' || 'partial' => [
        _barButton('Resend', LucideIcons.send, _send),
        _barButton('Record payment', LucideIcons.wallet, _recordPayment),
        _barButton('Mark paid', LucideIcons.check, _markPaid, primary: true),
      ],
      'paid' => [
        _barButton('Preview', LucideIcons.eye, _preview),
        _barButton(
          'Resend receipt',
          LucideIcons.mail_check,
          _resendReceipt,
          primary: true,
        ),
      ],
      _ => const [],
    };

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        Navigator.of(context).pop(_changed);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            '${_invoice['invoice_number'] ?? 'Invoice #${_invoice['id']}'}',
          ),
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
                if (payable && _currency == 'INR')
                  MenuAction('Pay now link', LucideIcons.credit_card, _payNow),
                if (status == 'paid')
                  MenuAction(
                    'Resend receipt',
                    LucideIcons.mail_check,
                    _resendReceipt,
                  ),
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
            const SizedBox(width: 4),
          ],
        ),
        bottomNavigationBar: bar.isEmpty ? null : ActionBar(children: bar),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          children: [
            Container(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 20),
              decoration: BoxDecoration(
                color: AppColors.card,
                borderRadius: AppRadius.xlAll,
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                children: [
                  StatusBadge(meta: Status.get(Status.invoices, status)),
                  const SizedBox(height: 8),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: RollingNumber(
                      _money(_total),
                      style: AppText.display(
                        TextStyle(
                          color: AppColors.text,
                          fontSize: 36,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text.rich(
                    TextSpan(
                      children: [
                        if (dueDate != null && dueDate.isNotEmpty)
                          TextSpan(text: 'Due ${Fmt.shortDate(dueDate)}'),
                        if (late) ...[
                          const TextSpan(text: ' · '),
                          TextSpan(
                            text: due,
                            style: TextStyle(
                              color: AppColors.red,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ] else if (status == 'paid' && due.isNotEmpty) ...[
                          const TextSpan(text: ' · '),
                          TextSpan(text: due),
                        ],
                      ],
                    ),
                    textAlign: TextAlign.center,
                    style: sat(13, color: AppColors.textMuted),
                  ),
                  if (status == 'sent' ||
                      status == 'overdue' ||
                      status == 'partial') ...[
                    const SizedBox(height: 10),
                    SentViewedLine(
                      sentAt: _invoice['sent_at'] as String?,
                      viewedAt: _invoice['viewed_at'] as String?,
                      awaiting: true,
                      center: true,
                    ),
                  ],
                ],
              ),
            ),
            if (client != null) ...[
              const SectionHead('Bill to'),
              ListGroup(
                children: [
                  ListRow(
                    leading: const IconTile(LucideIcons.building),
                    title: '${client['name'] ?? '—'}',
                    subtitle: [
                      '${client['email'] ?? ''}'.trim(),
                      '${client['phone'] ?? ''}'.trim(),
                    ].where((e) => e.isNotEmpty).join(' · '),
                  ),
                ],
              ),
            ],
            const SectionHead('Items'),
            Container(
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: AppColors.card,
                borderRadius: AppRadius.lgAll,
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                children: [
                  for (final item in items) ...[
                    line(
                      '${item['description'] ?? '—'}',
                      _money(
                        ((item['rate'] as num?)?.toDouble() ?? 0) *
                            ((item['quantity'] as num?)?.toDouble() ?? 1),
                      ),
                      sub:
                          '${item['quantity'] ?? 1} × ${_money(item['rate'] as num? ?? 0)}',
                    ),
                    Divider(height: 1, color: AppColors.borderSoft),
                  ],
                  line('Subtotal', _money(_subtotal)),
                  if (tax > 0) ...[
                    Divider(height: 1, color: AppColors.borderSoft),
                    line('Tax', _money(tax)),
                  ],
                  Container(
                    color: AppColors.cardRaised,
                    child: line('Total', _money(_total), strong: true),
                  ),
                ],
              ),
            ),
            const SectionHead('Details'),
            KvCard(
              rows: [
                (
                  'Issued',
                  Fmt.date(
                    _invoice['issue_date'] as String? ??
                        _invoice['created_at'] as String?,
                  ),
                ),
                ('Due', dueDate == null ? null : Fmt.date(dueDate)),
                ('Currency', _currency),
                ('Notes', _invoice['notes'] as String?),
                ('Terms', _invoice['terms'] as String?),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
