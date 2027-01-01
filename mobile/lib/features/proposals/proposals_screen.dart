import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/list_page.dart';
import 'proposal_detail_screen.dart';
import 'proposal_form_screen.dart';

class ProposalsScreen extends StatefulWidget {
  const ProposalsScreen({super.key});

  @override
  State<ProposalsScreen> createState() => _ProposalsScreenState();
}

class _ProposalsScreenState extends State<ProposalsScreen> {
  late final _list = PagedList(
    cacheKey: 'proposals_',
    fetch: ApiClient.instance.proposalsList,
  );

  @override
  void dispose() {
    _list.dispose();
    super.dispose();
  }

  void _open(Widget screen) =>
      Navigator.of(context).push(AppMotion.page<Object?>(screen));

  /// Worth of the proposals a lead has not answered. Only when every row is
  /// loaded, unfiltered and in one currency, so it is never partial or mixed.
  String? _waiting(List<Json> rows) {
    if (_list.hasMore || _list.filtered) return null;
    final open = [
      for (final p in rows)
        if (p['status'] == 'sent' || p['status'] == 'viewed') p,
    ];
    final currencies = {for (final p in open) p['currency'] ?? 'INR'};
    if (currencies.length != 1) return null;
    return Fmt.money(
      open.fold<double>(0, (a, p) => a + totalOf(p)),
      currency: '${currencies.first}',
    );
  }

  @override
  Widget build(BuildContext context) => ListPage(
    list: _list,
    title: 'Proposals',
    noun: 'proposals',
    searchHint: 'Title or number',
    filters: const [
      FilterGroup(
        key: 'status',
        label: 'Status',
        options: [
          MapEntry('draft', 'Draft'),
          MapEntry('sent', 'Sent'),
          MapEntry('viewed', 'Viewed'),
          MapEntry('accepted', 'Accepted'),
          MapEntry('rejected', 'Rejected'),
        ],
      ),
      FilterGroup(
        key: 'sort',
        label: 'Sort',
        options: [
          MapEntry('newest', 'Newest'),
          MapEntry('oldest', 'Oldest'),
          MapEntry('title', 'Title'),
          MapEntry('amount', 'Amount'),
        ],
      ),
    ],
    body: (rows, row) {
      final waiting = _waiting(rows);
      return [
        if (waiting != null)
          SliverToBoxAdapter(
            child: MoneyHead(label: 'Waiting for an answer', value: waiting),
          ),
        SliverListGroup(
          itemCount: rows.length,
          itemBuilder: (_, i) => EntranceFade(index: i, child: row(rows[i])),
        ),
      ];
    },
    row: (proposal, state) => ProposalRow(proposal: proposal, state: state),
    onOpen: (proposal) => _open(ProposalDetailScreen(proposal: proposal)),
    onAdd: () => _open(const ProposalFormScreen()),
    addLabel: 'New proposal',
    emptyTitle: 'No proposals yet',
    emptyMessage: 'Write one for a lead, then send it from here.',
    emptyIcon: LucideIcons.file_text,
    onDelete: ApiClient.instance.proposalDelete,
    onStatus: ApiClient.instance.proposalStatus,
    csv: CsvSpec('proposals', {
      'Number': (p) => p['proposal_number'],
      'Title': (p) => p['title'],
      'Lead': (p) => p['lead'] is Map ? p['lead']['name'] : '',
      'Total': (p) => totalOf(p).toStringAsFixed(2),
      'Status': (p) => p['status'],
      'Created': (p) => csvDate(p['created_at']),
    }),
  );
}

double totalOf(Map<String, dynamic> proposal) {
  final pricing = parseJsonList(proposal['pricing']);
  if (pricing.isEmpty) return 0;
  return pricing.fold<double>(0, (sum, item) {
    final qty = (item['quantity'] as num?)?.toDouble() ?? 1;
    final rate = (item['rate'] as num?)?.toDouble() ?? 0;
    return sum + qty * rate;
  });
}

class ProposalRow extends StatelessWidget {
  const ProposalRow({super.key, required this.proposal, required this.state});

  final Json proposal;
  final RowState state;

  @override
  Widget build(BuildContext context) {
    final lead = proposal['lead'];
    final title = '${proposal['title'] ?? 'Untitled'}';
    final status = Status.get(Status.proposals, proposal['status'] as String?);
    final total = totalOf(proposal);
    return RecordRow(
      semanticLabel: 'Proposal: $title, ${status.label}',
      state: state,
      title: title,
      end: total > 0
          ? Fmt.money(total, currency: proposal['currency'] as String?)
          : null,
      subtitle: lead is Map ? '${lead['name'] ?? ''}'.trim() : '',
      note: 'Created ${Fmt.timeAgo(proposal['created_at'] as String?)}',
      tail: StatusBadge(meta: status),
    );
  }
}
