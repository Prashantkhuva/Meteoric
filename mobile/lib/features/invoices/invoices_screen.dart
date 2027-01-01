import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/data_cache.dart';
import '../../core/formatters.dart';
import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/list_page.dart';
import 'invoice_detail_screen.dart';
import 'invoice_form_screen.dart';

class InvoicesScreen extends StatefulWidget {
  const InvoicesScreen({super.key});

  @override
  State<InvoicesScreen> createState() => _InvoicesScreenState();
}

class _InvoicesScreenState extends State<InvoicesScreen> {
  late final _list = PagedList(
    cacheKey: 'invoices_',
    fetch: ApiClient.instance.invoicesList,
    onRows: (_) => _loadTotal(),
  );

  /// Everything still owed, in rupees. The server adds it up, so it never
  /// depends on how many rows are loaded here.
  num? _toCollect;

  Future<void> _loadTotal() async {
    try {
      final (res, _) = await DataCache.instance.getOrFetch(
        key: 'overview',
        fetch: ApiClient.instance.overview,
      );
      final stats = res?['stats'];
      if (mounted && stats is Map) {
        setState(() => _toCollect = stats['totalOutstandingInr'] as num?);
      }
    } catch (_) {
      // The list works without the headline number.
    }
  }

  @override
  void dispose() {
    _list.dispose();
    super.dispose();
  }

  void _open(Widget screen) =>
      Navigator.of(context).push(AppMotion.page<Object?>(screen));

  @override
  Widget build(BuildContext context) => ListPage(
    list: _list,
    title: 'Invoices',
    noun: 'invoices',
    searchHint: 'Number or client',
    filters: const [
      FilterGroup(
        key: 'status',
        label: 'Status',
        options: [
          MapEntry('draft', 'Draft'),
          MapEntry('sent', 'Sent'),
          MapEntry('paid', 'Paid'),
          MapEntry('overdue', 'Overdue'),
          MapEntry('cancelled', 'Cancelled'),
        ],
      ),
      FilterGroup(
        key: 'sort',
        label: 'Sort',
        options: [
          MapEntry('newest', 'Newest'),
          MapEntry('oldest', 'Oldest'),
          MapEntry('number', 'Number'),
          MapEntry('amount', 'Amount'),
          MapEntry('deadline', 'Due date'),
        ],
      ),
    ],
    body: _body,
    row: (invoice, state) => InvoiceRow(invoice: invoice, state: state),
    onOpen: (invoice) => _open(InvoiceDetailScreen(invoice: invoice)),
    onAdd: () => _open(const InvoiceFormScreen()),
    addLabel: 'New invoice',
    emptyTitle: 'No invoices yet',
    emptyMessage: 'Invoices are billed to a client. Add a client first, then create the invoice.',
    emptyIcon: LucideIcons.receipt,
    onDelete: ApiClient.instance.invoiceDelete,
    onStatus: ApiClient.instance.invoiceStatus,
    csv: CsvSpec('invoices', {
      'Number': (i) => i['invoice_number'],
      'Client': (i) => i['client'] is Map ? i['client']['name'] : '',
      'Total': (i) => invoiceTotal(i).toStringAsFixed(2),
      'Currency': (i) => i['currency'],
      'Status': (i) => i['status'],
      'Due': (i) => csvDate(i['due_date']),
      'Created': (i) => csvDate(i['created_at']),
    }),
  );

  /// Grouped by what needs doing. A filter or another order shows one list.
  List<Widget> _body(List<Json> rows, Widget Function(Json) row) {
    final plain =
        _list.filtered || _list.filters['sort'] != _list.defaults['sort'];
    final groups = plain
        ? {'': rows}
        : {
            for (final title in _groups)
              title: [
                for (final r in rows)
                  if (invoiceGroup(r) == title) r,
              ],
          };
    var index = 0;
    return [
      if (!plain && (_toCollect ?? 0) > 0)
        SliverToBoxAdapter(
          child: MoneyHead(
            label: 'To collect',
            value: Fmt.money(_toCollect, currency: 'INR'),
          ),
        ),
      for (final MapEntry(key: title, value: group) in groups.entries)
        if (group.isNotEmpty) ...[
          if (title.isNotEmpty)
            SliverToBoxAdapter(
              child: SectionHead(
                title,
                action: _sum(group),
                padding: const EdgeInsets.only(top: 22),
              ),
            ),
          SliverListGroup(
            itemCount: group.length,
            itemBuilder: (_, i) =>
                EntranceFade(index: index++, child: row(group[i])),
          ),
        ],
    ];
  }

  /// Group total, shown only when it is exact: every row loaded, one
  /// currency, and nothing partly paid.
  String? _sum(List<Json> group) {
    final currencies = {for (final i in group) i['currency'] ?? 'INR'};
    if (_list.hasMore ||
        currencies.length != 1 ||
        group.any((i) => i['status'] == 'partial')) {
      return null;
    }
    return Fmt.money(
      group.fold<double>(0, (a, i) => a + invoiceTotal(i)),
      currency: '${currencies.first}',
    );
  }
}

const _groups = ['Late', 'Waiting', 'Drafts', 'Paid', 'Cancelled'];

String invoiceGroup(Json invoice) => switch (invoice['status']) {
  'draft' => 'Drafts',
  'paid' => 'Paid',
  'cancelled' => 'Cancelled',
  'overdue' => 'Late',
  _ => invoiceDueLabel(invoice).$2 ? 'Late' : 'Waiting',
};

/// "6 days late" / "Due 15 Dec" / "Paid 18 Nov" for an invoice row.
(String, bool) invoiceDueLabel(Map<String, dynamic> inv) {
  final status = inv['status'];
  if (status == 'paid') {
    final at = '${inv['paid_at'] ?? ''}';
    return (at.isEmpty ? 'Paid' : 'Paid ${Fmt.shortDate(at)}', false);
  }
  final due = DateTime.tryParse('${inv['due_date'] ?? ''}');
  if (due == null || status == 'cancelled' || status == 'draft') {
    return (status == 'draft' ? 'Draft' : '', false);
  }
  final today = DateUtils.dateOnly(DateTime.now());
  final late = today.difference(DateUtils.dateOnly(due)).inDays;
  if (late > 0) return ('$late ${late == 1 ? 'day' : 'days'} late', true);
  if (late == 0) return ('Due today', false);
  return ('Due ${Fmt.shortDate(inv['due_date'] as String?)}', false);
}

class InvoiceRow extends StatelessWidget {
  const InvoiceRow({super.key, required this.invoice, required this.state});

  final Json invoice;
  final RowState state;

  @override
  Widget build(BuildContext context) {
    final client = invoice['client'];
    final name = client is Map ? '${client['name'] ?? 'Client'}' : 'Client';
    final number = '${invoice['invoice_number'] ?? 'Invoice ${invoice['id']}'}';
    final status = Status.get(Status.invoices, invoice['status'] as String?);
    final (due, late) = invoiceDueLabel(invoice);
    return ListRow(
      semanticLabel: 'Invoice $number, $name, ${status.label}',
      selected: state.selected,
      onTap: state.onTap,
      onLongPress: state.onLongPress,
      leading: state.selecting
          ? CheckMark(checked: state.selected)
          : ClientSwatch(id: invoice['client_id'], name: name),
      title: name,
      subtitleWidget: Text.rich(
        TextSpan(
          text: number,
          children: [
            if (due.isNotEmpty && due != status.label)
              TextSpan(
                text: ', ${due[0].toLowerCase()}${due.substring(1)}',
                style: late ? TextStyle(color: AppColors.red) : null,
              ),
          ],
        ),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(color: AppColors.textMuted, fontSize: 13.5),
      ),
      trailing: RowEnd(
        top: Text(
          Fmt.money(
            invoiceTotal(invoice),
            currency: invoice['currency'] as String?,
          ),
          style: AppText.tabular(
            TextStyle(
              color: AppColors.text,
              fontSize: 15,
              fontWeight: FontWeight.w500,
            ),
          ),
        ),
        bottom: StatusBadge(meta: status),
      ),
    );
  }
}

/// Invoice total from its line items plus tax.
double invoiceTotal(Map<String, dynamic> invoice) {
  final rawItems = invoice['items'];
  final tax = (invoice['tax'] as num?)?.toDouble() ?? 0;
  List? items;
  if (rawItems is List) {
    items = rawItems;
  } else if (rawItems is String) {
    try {
      final parsed = jsonDecode(rawItems);
      if (parsed is List) items = parsed;
    } catch (_) {}
  }
  if (items == null || items.isEmpty) return 0;
  final subtotal = items.fold<double>(0, (sum, item) {
    final qty = (item['quantity'] as num?)?.toDouble() ?? 1;
    final rate = (item['rate'] as num?)?.toDouble() ?? 0;
    return sum + qty * rate;
  });
  return subtotal + tax;
}
