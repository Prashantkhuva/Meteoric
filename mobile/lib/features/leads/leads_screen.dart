import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/list_page.dart';
import '../home/home_tab.dart';
import 'lead_detail_screen.dart';
import 'lead_form_screen.dart';

class LeadsScreen extends StatefulWidget {
  const LeadsScreen({super.key, this.canSearchLeads = false});

  /// Shows the way to the Find segment when there are no leads.
  final bool canSearchLeads;

  @override
  State<LeadsScreen> createState() => _LeadsScreenState();
}

class _LeadsScreenState extends State<LeadsScreen> {
  static const _stages = [
    MapEntry('inquiry', 'Inquiry'),
    MapEntry('discovery', 'Discovery'),
    MapEntry('proposal', 'Proposal'),
    MapEntry('in_progress', 'In progress'),
    MapEntry('completed', 'Completed'),
    MapEntry('lost', 'Lost'),
  ];

  late final _list = PagedList(
    cacheKey: 'leads_',
    fetch: ApiClient.instance.leadsList,
    filters: const {
      'status': 'all',
      'score': 'all',
      'source': 'all',
      'sort': 'newest',
    },
    params: const {'withCounts': true},
    onRows: _loadDecisions,
  );

  /// The AI's latest read per lead, for the ones without a stored score.
  Map<int, String> _quality = {};

  @override
  void initState() {
    super.initState();
    leadStage.addListener(_onStage);
    _onStage();
  }

  /// A dome on Home was tapped: open that stage.
  void _onStage() {
    final stage = leadStage.value;
    if (stage == null) return;
    leadStage.value = null;
    _list.setFilters({'status': stage});
  }

  @override
  void dispose() {
    leadStage.removeListener(_onStage);
    _list.dispose();
    super.dispose();
  }

  Map<String, int>? _counts() {
    final counts = _list.raw['statusCounts'];
    if (counts is! Map) return null;
    final map = {
      for (final e in counts.entries) '${e.key}': (e.value as num).toInt(),
    };
    return {...map, 'all': map.values.fold(0, (a, b) => a + b)};
  }

  Future<void> _loadDecisions(List<Json> rows) async {
    final ids = [
      for (final r in rows)
        if (r['ai_category'] == null) PagedList.idOf(r),
    ];
    if (ids.isEmpty) return;
    try {
      final res = await ApiClient.instance.decisionsLatestForLeads(ids);
      final found = <int, String>{};
      ((res['data'] as Map?) ?? const {}).forEach((key, value) {
        final id = int.tryParse('$key');
        final result = value is Map ? value['result'] : null;
        final quality = result is Map ? result['quality'] : null;
        if (id != null && quality is String) found[id] = quality;
      });
      if (mounted) setState(() => _quality = {..._quality, ...found});
    } catch (_) {
      // The tag is optional; failures stay silent.
    }
  }

  void _open(Widget screen) =>
      Navigator.of(context).push(AppMotion.page<Object?>(screen));

  Future<void> _importCsv() async {
    try {
      final picked = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['csv'],
        withData: true,
      );
      final file = picked?.files.singleOrNull;
      if (file == null || file.bytes == null) return;
      final text = utf8.decode(file.bytes!, allowMalformed: true);
      final table = parseCsv(text);
      if (table.length < 2) {
        throw Exception('CSV has no data rows');
      }
      final headers = table.first.map((h) => h.trim().toLowerCase()).toList();
      final rows = <Map<String, dynamic>>[];
      for (final cells in table.skip(1)) {
        final row = <String, dynamic>{};
        for (var i = 0; i < headers.length && i < cells.length; i++) {
          row[headers[i]] = cells[i].trim();
        }
        rows.add(row);
      }
      if (!mounted) return;
      Toast.info(context, 'Importing ${rows.length} rows...');
      final res = await ApiClient.instance.leadsImport(rows);
      if (!mounted) return;
      final errors = (res['errors'] as List?) ?? const [];
      final imported = (res['imported'] as num?)?.toInt() ?? 0;
      if (errors.isEmpty) {
        Toast.success(context, 'Imported $imported leads');
      } else {
        Toast.info(context, 'Imported $imported · ${errors.length} skipped');
      }
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    }
  }

  @override
  Widget build(BuildContext context) => ListPage(
    list: _list,
    title: 'Leads',
    noun: 'leads',
    searchHint: 'Name, email or company',
    counts: _counts,
    filters: const [
      FilterGroup(key: 'status', label: 'Stage', options: _stages),
      FilterGroup(
        key: 'score',
        label: 'Score',
        options: [
          MapEntry('hot', 'Hot'),
          MapEntry('warm', 'Warm'),
          MapEntry('cold', 'Cold'),
          MapEntry('scored', 'Scored'),
          MapEntry('unscored', 'Unscored'),
        ],
      ),
      FilterGroup(
        key: 'source',
        label: 'Source',
        options: [
          MapEntry('website', 'Website'),
          MapEntry('cal.com', 'Cal.com'),
          MapEntry('manual', 'Manual'),
          MapEntry('csv_import', 'CSV'),
          MapEntry('whatsapp', 'WhatsApp'),
          MapEntry('other', 'Other'),
        ],
      ),
      FilterGroup(
        key: 'sort',
        label: 'Sort',
        options: [
          MapEntry('newest', 'Newest'),
          MapEntry('oldest', 'Oldest'),
          MapEntry('name', 'Name A–Z'),
        ],
      ),
    ],
    row: (lead, state) => LeadRow(
      lead: lead,
      quality: _quality[PagedList.idOf(lead)],
      state: state,
    ),
    onOpen: (lead) => _open(LeadDetailScreen(lead: lead)),
    onAdd: () => _open(const LeadFormScreen()),
    addLabel: 'Add a lead',
    emptyTitle: 'No leads yet',
    emptyMessage: 'Leads from your website, Cal.com and imports show here.',
    emptyIcon: LucideIcons.user_search,
    emptySecondary: widget.canSearchLeads ? 'Find leads by city' : null,
    onEmptySecondary: () => leadsSegment.value = 2,
    onDelete: ApiClient.instance.leadDelete,
    onStatus: ApiClient.instance.leadStatus,
    menu: [MenuAction('Import CSV', LucideIcons.file_up, _importCsv)],
    csv: CsvSpec('leads', {
      'Name': (l) => l['name'],
      'Email': (l) => l['email'],
      'Phone': (l) => l['phone'],
      'Company': (l) => l['company'],
      'Services': (l) => l['services'],
      'Budget': (l) => l['budget'],
      'Currency': (l) => l['currency'],
      'Source': (l) => l['source'],
      'Score': (l) => l['ai_score'],
      'Status': (l) => l['status'],
      'Created': (l) => csvDate(l['created_at']),
    }),
  );
}

/// Next follow-up in words, with a colour when it needs attention. Null when
/// none is open.
(String, Color)? followUpLabel(Json lead, {DateTime? now}) {
  final closed = lead['status'] == 'lost' || lead['status'] == 'completed';
  final state = lead['follow_up_status'] ?? 'pending';
  final date = DateTime.tryParse('${lead['follow_up_at'] ?? ''}');
  if (closed || date == null || state == 'completed' || state == 'skipped') {
    return null;
  }
  final today = DateUtils.dateOnly(now ?? DateTime.now());
  final days = DateTime(
    date.year,
    date.month,
    date.day,
  ).difference(today).inDays;
  return switch (days) {
    < 0 => ('Follow-up is late', AppColors.red),
    0 => ('Follow up today', AppColors.amber),
    1 => ('Follow up tomorrow', AppColors.textMuted),
    _ => (
      'Follow up ${Fmt.shortDate('${lead['follow_up_at']}')}',
      AppColors.textMuted,
    ),
  };
}

/// Stages a lead walks through, as the four-part meter.
const leadSteps = ['inquiry', 'discovery', 'proposal', 'in_progress'];

int leadStep(Object? status) =>
    status == 'completed' ? leadSteps.length : leadSteps.indexOf('$status') + 1;

class LeadRow extends StatelessWidget {
  const LeadRow({
    super.key,
    required this.lead,
    required this.state,
    this.quality,
  });

  final Json lead;
  final RowState state;
  final String? quality;

  @override
  Widget build(BuildContext context) {
    final name = '${lead['name'] ?? 'No name'}';
    final status = Status.get(Status.leads, lead['status'] as String?);
    final score = lead['ai_score'];
    final ask = [lead['services'], lead['company'], lead['email']]
        .map((v) => '${v ?? ''}'.trim())
        .firstWhere((v) => v.isNotEmpty, orElse: () => '');
    final (note, color) =
        followUpLabel(lead) ??
        (
          'Added ${Fmt.timeAgo(lead['created_at'] as String?)}',
          AppColors.textFaint,
        );
    final budget = lead['budget'];
    return RecordRow(
      semanticLabel: 'Lead: $name, ${status.label}',
      state: state,
      title: name,
      end: budget is num && budget > 0
          ? Fmt.money(budget, currency: lead['currency'] as String?)
          : null,
      subtitle: ask,
      note: note,
      noteColor: color,
      tail: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          ScoreTag(
            category: (lead['ai_category'] as String?) ?? quality,
            score: score is num ? score : null,
          ),
          const SizedBox(width: 10),
          Text(
            status.label,
            style: TextStyle(
              color: lead['status'] == 'lost'
                  ? AppColors.red
                  : AppColors.textFaint,
              fontSize: 13.5,
            ),
          ),
        ],
      ),
      meter: StepMeter(
        done: leadStep(lead['status']),
        total: leadSteps.length,
        color: lead['status'] == 'completed' ? AppColors.emerald : null,
      ),
    );
  }
}
