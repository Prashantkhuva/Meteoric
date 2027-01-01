import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import 'dart:async';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/maps_link.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/detail_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/status_flow.dart';
import '../email/compose_email_screen.dart';
import '../proposals/proposal_form_screen.dart';
import 'lead_form_screen.dart';

class LeadDetailScreen extends StatefulWidget {
  const LeadDetailScreen({super.key, required this.lead});

  final Map<String, dynamic> lead;

  @override
  State<LeadDetailScreen> createState() => _LeadDetailScreenState();
}

class _LeadDetailScreenState extends State<LeadDetailScreen> {
  late Map<String, dynamic> _lead;
  Map<String, dynamic>? _decision;
  bool _decisionLoading = true;
  bool _busy = false;
  bool _changed = false;

  @override
  void initState() {
    super.initState();
    _lead = widget.lead;
    _loadDecision();
  }

  Future<void> _loadDecision() async {
    try {
      final res = await ApiClient.instance.decisionLatestForLead(
        (_lead['id'] as num).toInt(),
      );
      if (mounted) {
        setState(() {
          _decision = (res['data'] as Map?)?.cast<String, dynamic>();
          _decisionLoading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _decisionLoading = false);
    }
  }

  Future<void> _review(String verdict, {String? reason}) async {
    final decision = _decision;
    if (decision == null || _busy) return;
    await _run('Recorded', () async {
      await ApiClient.instance.decisionReview(
        (decision['id'] as num).toInt(),
        verdict,
        verdictReason: reason,
      );
      setState(() => _decision = {...decision, 'verdict': verdict});
      return {};
    });
  }

  Future<void> _run(
    String label,
    Future<Map<String, dynamic>> Function() fn,
  ) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await fn();
      if (!mounted) return;
      _snack(label);
      _changed = true;
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  /// Follow-up deadline as local DateTime. Date-only follow-ups (no time)
  /// count as due end of that day.
  DateTime? _followUpTarget(String date, String time) {
    final d = DateTime.tryParse(date);
    if (d == null) return null;
    final parts = time.split(':');
    final h = int.tryParse(parts.isNotEmpty ? parts[0] : '');
    final m = parts.length > 1 ? int.tryParse(parts[1]) : null;
    if (h == null) return DateTime(d.year, d.month, d.day, 23, 59);
    return DateTime(d.year, d.month, d.day, h, m ?? 0);
  }

  String _formatTime(String hhmm) {
    final parts = hhmm.split(':');
    final h = int.tryParse(parts[0]) ?? 0;
    final m = parts.length > 1 ? parts[1] : '00';
    final ampm = h >= 12 ? 'PM' : 'AM';
    final h12 = h % 12 == 0 ? 12 : h % 12;
    return '$h12:$m $ampm';
  }

  Future<void> _changeStatus(String status) async {
    await _run('Status updated', () async {
      await ApiClient.instance.leadStatus((_lead['id'] as num).toInt(), status);
      setState(() => _lead = {..._lead, 'status': status});
      return {};
    });
  }

  Future<void> _setFollowUp(String status, {String? date}) async {
    await _run('Follow-up updated', () async {
      await ApiClient.instance.leadFollowUp(
        (_lead['id'] as num).toInt(),
        status,
        date: date,
      );
      setState(
        () => _lead = {
          ..._lead,
          'follow_up_status': status,
          'follow_up_at': ?date,
        },
      );
      return {};
    });
  }

  Future<void> _reschedule() async {
    final current =
        DateTime.tryParse('${_lead['follow_up_at'] ?? ''}') ?? DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate:
          (current.isBefore(DateTime(2024, 1, 1)) ||
              current.isAfter(DateTime(2030, 12, 31)))
          ? DateTime.now()
          : current,
      firstDate: DateTime(2024, 1, 1),
      lastDate: DateTime(2030, 12, 31),
    );
    if (picked == null || !mounted) return;
    await _setFollowUp(
      'rescheduled',
      date: picked.toIso8601String().split('T').first,
    );
  }

  Future<void> _convert() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Convert to client?',
      message: 'Creates a client from this lead, marks the lead completed and sends a welcome email.',
      confirmLabel: 'Convert',
      icon: LucideIcons.building,
    );
    if (ok != true) return;

    await _run('Lead converted', () async {
      await ApiClient.instance.leadConvert((_lead['id'] as num).toInt());
      setState(() => _lead = {..._lead, 'status': 'completed'});
      return {};
    });
  }

  Future<void> _delete() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete ${_lead['name'] ?? 'this lead'}?',
      message: 'The lead and its history are removed. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    );
    if (ok != true) return;

    await _run('Lead deleted', () async {
      await ApiClient.instance.leadDelete((_lead['id'] as num).toInt());
      if (mounted) Navigator.of(context).pop(true);
      return {};
    });
  }

  Future<void> _reviewDisagree() async {
    final reasons = const [
      ('wrong_quality', 'Wrong quality'),
      ('wrong_status', 'Wrong status'),
      ('wrong_category', 'Wrong category'),
      ('spam_label_wrong', 'Spam label'),
      ('other', 'Other'),
    ];
    final reason = await showAppSheet<String>(
      context: context,
      builder: (sheet) => SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'What did it get wrong?',
                style: AppText.display(
                  TextStyle(color: AppColors.text, fontSize: 26),
                  tabular: false,
                ),
              ),
              const SizedBox(height: 8),
              ListGroup(
                children: [
                  for (final (value, label) in reasons)
                    ListRow(
                      title: label,
                      onTap: () => Navigator.pop(sheet, value),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
    if (reason == null) return;
    await _review('disagree', reason: reason);
  }

  /// "AI read: hot", why, and whether that was right.
  Widget _buildDecision() {
    final decision = _decision!;
    final result =
        (decision['result'] as Map?)?.cast<String, dynamic>() ?? const {};
    final quality = '${result['quality'] ?? 'not sure'}';
    final confidence = (decision['confidence'] as num?)?.toDouble();
    final verdict = decision['verdict'] as String?;
    final verdictReason = decision['verdict_reason'] as String?;
    final source = result['source'] ?? decision['source'];
    final factors = (result['factors'] as List?)?.cast<String>() ?? const [];
    final probs = ((result['probabilities'] as Map?)?['quality'] as Map?)
        ?.cast<String, dynamic>();
    final nextStatus = result['suggested_next_status'];
    final category = result['service_category'];
    final odds = [
      for (final k in const ['hot', 'warm', 'cold', 'spam'])
        if (probs?[k] is num)
          '${_cap(k)} ${((probs![k] as num) * 100).round()}%',
    ].join(', ');
    final muted = TextStyle(color: AppColors.textMuted, fontSize: 15);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHead(
          'AI read: ${quality.toLowerCase()}',
          action: verdict == null ? 'Do you agree?' : 'Recorded',
        ),
        Text(
          factors.isEmpty ? 'No reasons given.' : factors.join('\n'),
          style: muted.copyWith(height: 1.45),
        ),
        const SizedBox(height: 8),
        KvCard(
          rows: [
            if (confidence != null)
              ('Confidence', '${(confidence * 100).round()}%'),
            if (odds.isNotEmpty) ('Odds', odds),
            if (nextStatus != null) ('Suggests', _cap('$nextStatus')),
            if (category != null) ('Category', _cap('$category')),
            ('Decided by', source == 'rules' ? 'Rules' : 'AI model'),
          ],
        ),
        const SizedBox(height: 14),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            AppChip(
              label: 'Agree',
              icon: LucideIcons.thumbs_up,
              selected: verdict == 'agree',
              onTap: _busy || verdict != null ? null : () => _review('agree'),
            ),
            AppChip(
              label: 'Disagree',
              icon: LucideIcons.thumbs_down,
              selected: verdict != null && verdict != 'agree',
              onTap: _busy || verdict != null ? null : _reviewDisagree,
            ),
          ],
        ),
        const SizedBox(height: 12),
        Text(
          verdict != null && verdict != 'agree' && verdictReason != null
              ? 'You said: ${verdictReason.replaceAll('_', ' ')}.'
              : 'This is advice only. Nothing changes on its own.',
          style: TextStyle(color: AppColors.textFaint, fontSize: 13.5),
        ),
      ],
    );
  }

  static String _cap(String v) => v.isEmpty
      ? v
      : '${v[0].toUpperCase()}${v.substring(1).replaceAll('_', ' ')}';

  void _writeProposal() => Navigator.of(
    context,
  ).push(AppMotion.page(ProposalFormScreen(initialLeadId: '${_lead['id']}')));

  Future<void> _edit() async {
    final updated = await Navigator.of(
      context,
    ).push<Map<String, dynamic>>(AppMotion.page(LeadFormScreen(lead: _lead)));
    if (updated != null && mounted) {
      setState(() => _lead = {..._lead, ...updated});
      _changed = true;
    }
  }

  void _openStatusSheet() => showStatusSheet(
    context,
    title: 'Move lead',
    metaMap: Status.leads,
    transitions: StatusFlow.leads,
    current: _lead['status'] as String?,
    back: StatusFlow.leadsBack[_lead['status']],
    onSelect: _changeStatus,
    more: [
      if (_lead['status'] != 'completed')
        MenuAction('Convert to client', LucideIcons.building, _convert),
      MenuAction('Delete lead', LucideIcons.trash, _delete, destructive: true),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final name = '${_lead['name'] ?? '—'}';
    final score = _lead['ai_score'];
    final summary = '${_lead['ai_summary'] ?? ''}';
    // The scraper keeps the Google Maps link in the note; show it as a button instead.
    final (url: mapsUrl, rest: notes) = splitMapsLink(
      '${_lead['notes'] ?? ''}',
    );
    final email = '${_lead['email'] ?? ''}'.trim();
    final phone = '${_lead['phone'] ?? ''}'.trim();
    final tel = phone.replaceAll(RegExp(r'[^\d+]'), '');
    final followUp = '${_lead['follow_up_at'] ?? ''}';
    final followUpTime = '${_lead['follow_up_time'] ?? ''}';
    final followUpNote = '${_lead['follow_up_note'] ?? ''}';
    final followUpTarget = _followUpTarget(followUp, followUpTime);
    final followUpStatus = '${_lead['follow_up_status'] ?? 'pending'}';
    // Closed leads (completed/lost) take no follow-up actions; same rule as web.
    final leadClosed =
        _lead['status'] == 'lost' || _lead['status'] == 'completed';
    final followUpActive =
        !leadClosed &&
        (followUpStatus == 'pending' || followUpStatus == 'rescheduled');
    final followUpOverdue =
        followUpActive &&
        followUpTarget != null &&
        !followUpTarget.isAfter(DateTime.now());
    final followUpLabel = followUp.isEmpty
        ? ''
        : followUpTime.isEmpty
        ? Fmt.date(followUp)
        : '${Fmt.date(followUp)}, ${_formatTime(followUpTime)}';
    final status = _lead['status'] is String ? _lead['status'] as String : null;
    final next = StatusFlow.nextStep(StatusFlow.leads, status);
    final company = '${_lead['company'] ?? ''}'.trim();
    final details = '${_lead['details'] ?? ''}'.trim();
    final (fuLabel, fuColor) = switch (followUpStatus) {
      'completed' => ('Done', AppColors.emerald),
      'rescheduled' => ('Rescheduled', AppColors.sky),
      'skipped' => ('Skipped', AppColors.textMuted),
      _ =>
        followUpOverdue
            ? ('Overdue', AppColors.red)
            : ('Pending', AppColors.amber),
    };
    final budget = _lead['budget'] is num
        ? Fmt.moneyWithCurrency(
            _lead['budget'] as num,
            _lead['currency'] as String?,
          )
        : null;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        Navigator.of(context).pop(_changed);
      },
      child: DetailPage(
        actions: [
          BarIcon(
            icon: LucideIcons.pencil,
            tooltip: 'Edit lead',
            onPressed: _busy ? null : _edit,
          ),
          BarIcon(
            icon: LucideIcons.ellipsis_vertical,
            tooltip: 'More',
            onPressed: _busy ? null : _openStatusSheet,
          ),
        ],
        // Early leads need a proposal; after that the next stage is the job.
        bottom: next == null
            ? null
            : ActionBar(
                children: [
                  if (status == 'inquiry' || status == 'discovery')
                    AccentButton(
                      onPressed: _writeProposal,
                      child: const Text('Write proposal'),
                    )
                  else
                    AccentButton(
                      busy: _busy,
                      onPressed: () => _changeStatus(next),
                      child: Text(
                        'Move to ${Status.get(Status.leads, next).label.toLowerCase()}',
                      ),
                    ),
                ],
              ),
        children: [
          DetailTitle(name),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: Text(
                  company.isEmpty
                      ? 'Added ${Fmt.timeAgo(_lead['created_at'] as String?)}'
                      : company,
                  style: TextStyle(color: AppColors.textMuted, fontSize: 16),
                ),
              ),
              const SizedBox(width: 12),
              ScoreTag(
                category: _lead['ai_category'] as String?,
                score: score is num ? score : null,
              ),
            ],
          ),
          if (tel.isNotEmpty || email.isNotEmpty || mapsUrl != null) ...[
            const SizedBox(height: 22),
            ContactButtons(
              phone: phone,
              email: email,
              mapsUrl: mapsUrl,
              onEmail: () => Navigator.of(context)
                  .push(AppMotion.page(ComposeEmailScreen(initialTo: email))),
            ),
          ],
          const SizedBox(height: 34),
          PipelineProgress(
            flowKey: 'leads',
            metaMap: Status.leads,
            current: status,
            next: status == 'inquiry' || status == 'discovery' ? next : null,
            onNext: _busy || next == null ? null : () => _changeStatus(next),
          ),
          if (details.isNotEmpty) ...[
            const SizedBox(height: 20),
            NoteCard(
              label: 'What they asked for',
              text: details,
              // A long brief reads better at body size.
              large: details.length <= 140,
            ),
          ],
          if (followUp.isNotEmpty) ...[
            const SectionHead('Follow-up'),
            ListRow(
              title: followUpLabel,
              subtitle: followUpNote.isEmpty ? null : followUpNote,
              titleMaxLines: 2,
              subtitleMaxLines: 3,
              trailing: StatusPill(label: fuLabel, color: fuColor),
            ),
            const SizedBox(height: 4),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final (label, icon, tap) in [
                  if (followUpActive) ...[
                    (
                      'Done',
                      LucideIcons.check,
                      () => _setFollowUp('completed'),
                    ),
                    ('Skip', LucideIcons.x, () => _setFollowUp('skipped')),
                    ('Reschedule', LucideIcons.calendar, _reschedule),
                  ] else
                    (
                      'Reopen',
                      LucideIcons.rotate_ccw,
                      () => _setFollowUp('pending'),
                    ),
                ])
                  AppChip(label: label, icon: icon, onTap: _busy ? null : tap),
              ],
            ),
          ],
          const SizedBox(height: 22),
          KvCard(
            rows: [
              ('Budget', budget),
              ('Services', '${_lead['services'] ?? ''}'),
              (
                'Came from',
                _lead['source'] == null
                    ? null
                    : Status.get(Status.leadSources, _lead['source']).label,
              ),
              ('Added', Fmt.date(_lead['created_at'] as String?)),
              ('Email', email),
              ('Phone', phone),
              ('Notes', notes),
            ],
          ),
          if (summary.isNotEmpty) ...[
            const SizedBox(height: 20),
            NoteCard(label: 'AI summary', text: summary),
          ],
          AnimatedSize(
            duration: AppMotion.reduce(context)
                ? Duration.zero
                : AppMotion.push,
            curve: AppMotion.out,
            alignment: Alignment.topCenter,
            child: _decisionLoading
                ? const Padding(
                    padding: EdgeInsets.only(top: 34),
                    child: SkeletonRows(count: 1),
                  )
                : _decision == null
                ? const SizedBox(width: double.infinity)
                : _buildDecision(),
          ),
        ],
      ),
    );
  }
}
