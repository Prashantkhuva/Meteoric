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
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/status_flow.dart';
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
      ('spam_label_wrong', 'Spam wrong'),
      ('other', 'Other'),
    ];
    final ctx = context;
    if (!ctx.mounted) return;
    final reason = await showModalBottomSheet<String>(
      context: ctx,
      backgroundColor: AppColors.card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (bctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
              child: Text(
                'Why was the decision wrong?',
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
            for (final (value, label) in reasons)
              ListTile(
                dense: true,
                title: Text(
                  label,
                  style: TextStyle(
                    fontSize: 13,
                    fontFamily: 'Satoshi',
                    color: AppColors.text,
                  ),
                ),
                onTap: () => Navigator.pop(bctx, value),
              ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
    if (reason == null) return;
    await _review('disagree', reason: reason);
  }

  Widget _distributionBar(String quality, Map<String, dynamic>? probs) {
    if (probs == null || probs.isEmpty) {
      return const SizedBox.shrink();
    }
    const order = ['hot', 'warm', 'cold', 'spam'];
    final entries = <(String, double)>[];
    for (final k in order) {
      final v = (probs[k] as num?)?.toDouble() ?? 0;
      if (v > 0) entries.add((k, v));
    }
    if (entries.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              for (final (k, v) in entries)
                Expanded(
                  flex: (v * 1000).round().clamp(1, 1000),
                  child: Container(
                    height: 4,
                    margin: const EdgeInsets.only(right: 2),
                    decoration: BoxDecoration(
                      color: switch (k) {
                        'hot' => AppColors.emerald,
                        'warm' => AppColors.amber,
                        'spam' => AppColors.red,
                        _ => AppColors.sky,
                      }.withValues(alpha: 0.7),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            order
                .where((k) => probs[k] != null)
                .map(
                  (k) =>
                      '$k ${(((probs[k] as num?)?.toDouble() ?? 0) * 100).round()}%',
                )
                .join(' · '),
            style: TextStyle(
              color: AppColors.textFaint,
              fontSize: 10,
              fontFamily: 'Satoshi',
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDecision() {
    final decision = _decision!;
    final result =
        (decision['result'] as Map?)?.cast<String, dynamic>() ?? const {};
    final quality = result['quality'] as String?;
    final color = switch (quality) {
      'hot' => AppColors.emerald,
      'warm' => AppColors.amber,
      'spam' => AppColors.red,
      _ => AppColors.sky,
    };
    final confidence = (decision['confidence'] as num?)?.toDouble();
    final verdict = decision['verdict'] as String?;
    final verdictReason = decision['verdict_reason'] as String?;
    final source =
        (result['source'] as String?) ?? (decision['source'] as String?);
    final factors = (result['factors'] as List?)?.cast<String>() ?? const [];
    final probs = (result['probabilities'] as Map?)?.cast<String, dynamic>();
    final qualityProbs = (probs?['quality'] as Map?)?.cast<String, dynamic>();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.10),
                borderRadius: AppRadius.pillAll,
              ),
              child: Text(
                _cap(quality ?? '—'),
                style: TextStyle(
                  color: color,
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
            const SizedBox(width: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                borderRadius: AppRadius.pillAll,
                color: AppColors.overlay,
              ),
              child: Text(
                source == 'rules' ? 'Rules' : 'JEV',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
            const SizedBox(width: 10),
            if (confidence != null)
              Text(
                '${(confidence * 100).round()}% confidence',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 12,
                  fontFamily: 'Satoshi',
                ),
              ),
          ],
        ),
        _distributionBar(quality ?? 'cold', qualityProbs),
        const SizedBox(height: 12),
        DetailRow(
          label: 'Next status',
          value: (result['suggested_next_status'] ?? '—').toString(),
        ),
        DetailRow(
          label: 'Category',
          value: _cap((result['service_category'] ?? '—').toString()),
        ),
        if (factors.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text(
            'Why',
            style: TextStyle(
              color: AppColors.textMuted,
              fontSize: 12.5,
              fontWeight: FontWeight.w700,
              fontFamily: 'Satoshi',
            ),
          ),
          const SizedBox(height: 6),
          for (final f in factors)
            Padding(
              padding: const EdgeInsets.only(bottom: 3),
              child: Text(
                '• $f',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 11,
                  height: 1.35,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
        ],
        const SizedBox(height: 12),
        if (verdict == null)
          Row(
            children: [
              Expanded(
                child: GhostButton(
                  height: 40,
                  onPressed: _busy ? null : () => _review('agree'),
                  child: const Text('Agree'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: GhostButton(
                  height: 40,
                  onPressed: _busy ? null : _reviewDisagree,
                  child: const Text('Disagree'),
                ),
              ),
            ],
          )
        else
          Text(
            verdict == 'agree'
                ? 'You agreed with this decision.'
                : 'You disagreed${verdictReason != null ? ' (${verdictReason.replaceAll('_', ' ')})' : ''}.',
            style: TextStyle(
              color: verdict == 'agree' ? AppColors.emerald : AppColors.red,
              fontSize: 12,
              fontFamily: 'Satoshi',
            ),
          ),
        const SizedBox(height: 8),
        Text(
          'Shadow mode — nothing changes automatically.',
          style: TextStyle(
            color: AppColors.textFaint,
            fontSize: 10,
            fontFamily: 'Satoshi',
          ),
        ),
      ],
    );
  }

  static String _cap(String v) => v.isEmpty
      ? v
      : '${v[0].toUpperCase()}${v.substring(1).replaceAll('_', ' ')}';

  Widget _followUpAction(String label, IconData icon, VoidCallback onTap) {
    return SizedBox(
      height: 36,
      child: OutlinedButton.icon(
        onPressed: _busy ? null : onTap,
        icon: Icon(icon, size: 15),
        label: Text(label),
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(0, 36),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          textStyle: const TextStyle(
            fontFamily: 'Satoshi',
            fontSize: 13,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }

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
        : '${Fmt.date(followUp)} · ${_formatTime(followUpTime)}';
    final status = _lead['status'] is String ? _lead['status'] as String : null;
    final next = StatusFlow.nextStep(StatusFlow.leads, status);
    final source = _lead['source'] == null
        ? null
        : 'via ${Status.get(Status.leadSources, _lead['source']).label}';
    final headerSub = [
      if ('${_lead['company'] ?? ''}'.isNotEmpty) '${_lead['company']}',
      ?source,
      Fmt.timeAgo(_lead['created_at'] as String?),
    ].where((e) => e.isNotEmpty).join(' · ');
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
      child: Scaffold(
        appBar: AppBar(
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
            const SizedBox(width: 4),
          ],
        ),
        bottomNavigationBar: next == null
            ? null
            : ActionBar(
                children: [
                  AccentButton(
                    height: 50,
                    onPressed: _busy ? null : () => _changeStatus(next),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text('Move to ${Status.get(Status.leads, next).label}'),
                        const SizedBox(width: 8),
                        Icon(
                          LucideIcons.arrow_right,
                          size: 18,
                          color: AppColors.onAccent,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          children: [
            Row(
              children: [
                Avatar(name, size: 56),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name,
                        style: AppText.display(
                          TextStyle(
                            color: AppColors.text,
                            fontSize: 22,
                            fontWeight: FontWeight.w600,
                          ),
                          tabular: false,
                        ),
                      ),
                      if (headerSub.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          headerSub,
                          style: TextStyle(
                            color: AppColors.textMuted,
                            fontSize: 12.5,
                            fontFamily: 'Satoshi',
                          ),
                        ),
                      ],
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          StatusBadge(meta: Status.get(Status.leads, status)),
                          ScoreTag(
                            category: _lead['ai_category'] as String?,
                            score: score is num ? score : null,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
            if (tel.isNotEmpty || email.isNotEmpty || mapsUrl != null) ...[
              const SizedBox(height: 16),
              ContactButtons(phone: phone, email: email, mapsUrl: mapsUrl),
            ],
            const SizedBox(height: 14),
            PipelineProgress(
              flowKey: 'leads',
              metaMap: Status.leads,
              current: status,
            ),
            if (score != null || summary.isNotEmpty) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.tint,
                  borderRadius: AppRadius.xlAll,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          LucideIcons.sparkles,
                          size: 16,
                          color: AppColors.accent,
                        ),
                        const SizedBox(width: 8),
                        Text(
                          [
                            if (score is num)
                              'AI score ${score.toStringAsFixed(0)}',
                            if (_lead['ai_category'] != null)
                              _cap('${_lead['ai_category']}'),
                          ].join(' · '),
                          style: TextStyle(
                            color: AppColors.text,
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                            fontFamily: 'Satoshi',
                          ),
                        ),
                      ],
                    ),
                    if (summary.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      Text(
                        summary,
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 13,
                          height: 1.45,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
            if (followUp.isNotEmpty) ...[
              const SectionHead('Follow-up'),
              ListGroup(
                children: [
                  ListRow(
                    leading: IconTile(
                      LucideIcons.alarm_clock,
                      color: followUpOverdue ? AppColors.red : AppColors.amber,
                    ),
                    title: followUpLabel,
                    subtitle: followUpNote.isEmpty ? null : '“$followUpNote”',
                    titleMaxLines: 2,
                    subtitleMaxLines: 2,
                    trailing: StatusBadge(meta: StatusMeta(fuLabel, fuColor)),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: followUpActive
                          ? [
                              _followUpAction(
                                'Done',
                                LucideIcons.check,
                                () => _setFollowUp('completed'),
                              ),
                              _followUpAction(
                                'Skip',
                                LucideIcons.x,
                                () => _setFollowUp('skipped'),
                              ),
                              _followUpAction(
                                'Reschedule',
                                LucideIcons.calendar,
                                _reschedule,
                              ),
                            ]
                          : [
                              _followUpAction(
                                'Reopen',
                                LucideIcons.rotate_ccw,
                                () => _setFollowUp('pending'),
                              ),
                            ],
                    ),
                  ),
                ],
              ),
            ],
            const SectionHead('Details'),
            KvCard(
              rows: [
                ('Email', email),
                ('Phone', phone),
                ('Company', '${_lead['company'] ?? ''}'),
                ('Services', '${_lead['services'] ?? ''}'),
                ('Budget', budget),
                ('Created', Fmt.date(_lead['created_at'] as String?)),
                ('Details', '${_lead['details'] ?? ''}'),
                ('Notes', notes),
              ],
            ),
            if (!_decisionLoading && _decision != null) ...[
              const SectionHead('AI decision'),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: AppElevation.card,
                child: _buildDecision(),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
