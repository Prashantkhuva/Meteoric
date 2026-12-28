import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/rich_text_editor_screen.dart';
import '../../shared/widgets/skeleton.dart';

class ProposalFormScreen extends StatefulWidget {
  const ProposalFormScreen({super.key, this.proposal, this.initialLeadId});

  final Map<String, dynamic>? proposal;

  /// Start a new proposal for this lead, e.g. from the client page.
  final String? initialLeadId;

  @override
  State<ProposalFormScreen> createState() => _ProposalFormScreenState();
}

class _ProposalFormScreenState extends State<ProposalFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _title = TextEditingController(
    text: widget.proposal?['title'] ?? '',
  );
  late final _timeline = TextEditingController(
    text: widget.proposal?['timeline'] ?? '',
  );
  late final _terms = TextEditingController(
    text: widget.proposal?['terms'] ?? '',
  );

  String? _leadId;
  String _currency = 'INR';
  dynamic _content;
  List<Map<String, dynamic>> _pricing = [];
  bool _saving = false;
  bool _generating = false;
  bool _dirty = false;
  bool _leadsLoaded = false;
  List<Map<String, dynamic>> _leads = [];
  String? _leadsError;

  bool get _isEdit => widget.proposal != null;

  @override
  void initState() {
    super.initState();
    final rawLeadId = widget.proposal?['lead_id'];
    _leadId = rawLeadId?.toString() ?? widget.initialLeadId;
    _currency = widget.proposal?['currency']?.toString() ?? 'INR';
    _content = widget.proposal?['content'];
    final raw = widget.proposal?['pricing'];
    _pricing = List.of(parseJsonList(raw));
    _loadLeads();
    for (final c in [_title, _timeline, _terms]) {
      onTextChanged(c, () {
        if (!_dirty) setState(() => _dirty = true);
      });
    }
  }

  @override
  void dispose() {
    _title.dispose();
    _timeline.dispose();
    _terms.dispose();
    super.dispose();
  }

  Future<void> _loadLeads() async {
    setState(() {
      _leadsError = null;
    });
    try {
      final res = await ApiClient.instance.leadsSimple();
      if (mounted) {
        setState(() {
          _leads = ((res['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _leadsLoaded = true;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _leadsError = err.toString();
          _leadsLoaded = true;
        });
      }
    }
  }

  Future<void> _generate() async {
    if (_leadId == null) {
      _snack('Select a lead first', isError: true);
      return;
    }
    setState(() => _generating = true);
    try {
      final res = await ApiClient.instance.proposalDraft(int.parse(_leadId!));
      if (!mounted) return;
      final draft = res['data'] as Map<String, dynamic>? ?? const {};
      setState(() {
        if (draft['title'] != null) _title.text = draft['title'] as String;
        if (draft['timeline'] != null) {
          _timeline.text = draft['timeline'] as String;
        }
        if (draft['terms'] != null) _terms.text = draft['terms'] as String;
        if (draft['content'] != null) _content = draft['content'];
        if (draft['pricing'] is List) {
          _pricing = (draft['pricing'] as List)
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
        }
      });
      _snack('Draft generated');
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = {
      if (_isEdit) 'id': (widget.proposal!['id'] as num).toInt(),
      if (_leadId != null && _leadId!.isNotEmpty)
        'lead_id': int.tryParse(_leadId!),
      'title': _title.text.trim(),
      if (_content != null) 'content': _content,
      'pricing': _pricing,
      'currency': _currency,
      'timeline': _timeline.text.trim(),
      'terms': _terms.text.trim(),
    };

    try {
      if (_isEdit) {
        await ApiClient.instance.proposalUpdate(payload);
      } else {
        await ApiClient.instance.proposalCreate(payload);
      }
      if (!mounted) return;
      _snack(_isEdit ? 'Proposal updated' : 'Proposal created');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  void _addPricingRow() {
    setState(() {
      _pricing.add({'description': '', 'quantity': 1, 'rate': 0});
      _dirty = true;
    });
  }

  void _removePricingRow(int i) {
    setState(() {
      _pricing.removeAt(i);
      _dirty = true;
    });
  }

  Map<String, dynamic>? get _selectedLead {
    for (final l in _leads) {
      if ('${l['id']}' == _leadId) return l;
    }
    return null;
  }

  Future<void> _pickLead() async {
    final picked = await showPickerSheet(
      context,
      hint: 'Search leads',
      selectedId: _leadId,
      noneLabel: 'No lead linked',
      noneIcon: LucideIcons.user_x,
      options: [
        for (final l in _leads)
          PickerOption(
            id: '${l['id']}',
            title: '${l['name'] ?? '—'}',
            subtitle: '${l['company'] ?? l['email'] ?? ''}',
            leading: Avatar('${l['name'] ?? '?'}'),
          ),
      ],
    );
    if (picked == null || !mounted) return;
    setState(() {
      _leadId = picked.isEmpty ? null : picked;
      _dirty = true;
    });
  }

  Future<bool> _onWillPop() async {
    if (!_dirty) return true;
    return confirmDiscard(context);
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) async {
        if (didPop) return;
        final shouldPop = await _onWillPop();
        if (shouldPop && context.mounted) Navigator.pop(context);
      },
      child: UnfocusOnTap(
        child: AppScaffold(
          title: _isEdit ? 'Edit proposal' : 'New proposal',
          bottomBar: SaveBar(
            label: _isEdit ? 'Save changes' : 'Create proposal',
            saving: _saving,
            onPressed: _save,
          ),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                LabeledField(label: 'Lead', child: _leadField()),
                LabeledTextField(
                  controller: _title,
                  label: 'Title',
                  hint: 'e.g. Website redesign',
                  required: true,
                ),
                _labelRow(
                  'Pricing',
                  TextButton.icon(
                    onPressed: _addPricingRow,
                    icon: const Icon(LucideIcons.plus, size: 15),
                    label: const Text('Add line'),
                  ),
                ),
                _pricingSection(),
                const SizedBox(height: 14),
                LabeledField(
                  label: 'Currency',
                  child: ChoiceChips(
                    options: const [
                      MapEntry('INR', 'INR ₹'),
                      MapEntry('USD', 'USD \$'),
                      MapEntry('EUR', 'EUR €'),
                      MapEntry('GBP', 'GBP £'),
                      MapEntry('AED', 'AED'),
                    ],
                    value: _currency,
                    onChanged: (v) => setState(() {
                      _currency = v;
                      _dirty = true;
                    }),
                  ),
                ),
                _labelRow(
                  'Proposal content',
                  TextButton.icon(
                    onPressed: _generating ? null : _generate,
                    icon: _generating
                        ? const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(LucideIcons.sparkles, size: 15),
                    label: Text(_generating ? 'Generating…' : 'AI generate'),
                  ),
                ),
                _contentSection(),
                const SizedBox(height: 14),
                LabeledTextField(
                  controller: _timeline,
                  label: 'Timeline',
                  hint: 'e.g. 5 weeks',
                ),
                LabeledTextField(
                  controller: _terms,
                  label: 'Terms',
                  hint: 'e.g. 50% upfront, rest on launch',
                  maxLines: 3,
                  textInputAction: TextInputAction.newline,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// Field label with an action link on the right (mockup "+ Add line").
  Widget _labelRow(String label, Widget action) => Padding(
    padding: const EdgeInsets.only(left: 2),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              color: AppColors.textMuted,
              fontSize: 13,
              fontWeight: FontWeight.w700,
              fontFamily: 'Satoshi',
            ),
          ),
        ),
        action,
      ],
    ),
  );

  Widget _leadField() {
    if (_leadsError != null) {
      return Row(
        children: [
          Expanded(
            child: Text(
              'Could not load leads: $_leadsError',
              style: TextStyle(
                color: AppColors.red,
                fontSize: 11,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
          TextButton(onPressed: _loadLeads, child: const Text('Retry')),
        ],
      );
    }
    if (!_leadsLoaded) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: SkeletonLoader(
          child: Container(
            height: 56,
            decoration: BoxDecoration(
              color: AppColors.inputFillDark,
              borderRadius: AppRadius.mdAll,
              border: Border.all(color: AppColors.border),
            ),
          ),
        ),
      );
    }

    final lead = _selectedLead;
    final name = '${lead?['name'] ?? ''}'.trim();
    return ListGroup(
      children: [
        ListRow(
          leading: lead == null
              ? const IconTile(LucideIcons.user_plus)
              : Avatar(name.isEmpty ? '?' : name),
          title: lead == null ? 'Choose a lead' : name,
          subtitle: lead == null
              ? 'Optional · needed for AI generate'
              : '${lead['company'] ?? lead['email'] ?? ''}',
          chevron: true,
          onTap: _pickLead,
        ),
      ],
    );
  }

  Widget _contentSection() {
    final hasContent = _content != null;
    return Material(
      color: AppColors.card,
      borderRadius: AppRadius.inputAll,
      child: InkWell(
        borderRadius: AppRadius.inputAll,
        onTap: _openEditor,
        child: Container(
          constraints: const BoxConstraints(minHeight: 96),
          padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
          decoration: BoxDecoration(
            borderRadius: AppRadius.inputAll,
            border: Border.all(color: AppColors.border),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  hasContent
                      ? _contentPreview()
                      : 'Tap to write, or use AI generate',
                  maxLines: 4,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: hasContent ? AppColors.text : AppColors.textFaint,
                    fontSize: 14,
                    height: 1.45,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Icon(
                LucideIcons.maximize_2,
                size: 17,
                color: AppColors.textMuted,
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _contentPreview() {
    if (_content is String) {
      return (_content as String)
          .replaceAll(RegExp(r'<[^>]*>'), ' ')
          .replaceAll(RegExp(r'\s+'), ' ')
          .trim();
    }
    if (_content is Map && (_content as Map)['content'] is List) {
      final parts = <String>[];
      for (final node in ((_content as Map)['content'] as List).cast<Map>()) {
        if (node['content'] is List) {
          for (final leaf in (node['content'] as List).cast<Map>()) {
            if (leaf['text'] is String) parts.add(leaf['text'] as String);
          }
        }
      }
      return parts.join(' ');
    }
    return 'Content added';
  }

  Future<void> _openEditor() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => RichTextEditorScreen(
          initialContent: _content,
          title: 'Proposal content',
          onSave: (content) => setState(() {
            _content = content;
            _dirty = true;
          }),
        ),
      ),
    );
  }

  Widget _pricingSection() => LineItemsCard(
    items: _pricing,
    currency: _currency,
    keyPrefix: 'pricing',
    emptyText: 'No line items yet. Add one to price this proposal.',
    onChanged: () => setState(() => _dirty = true),
    onRemove: _removePricingRow,
  );
}
