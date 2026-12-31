import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

import '../../core/api_client.dart';
import '../../core/phone.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/form_kit.dart';

class LeadFormScreen extends StatefulWidget {
  const LeadFormScreen({super.key, this.lead});

  final Map<String, dynamic>? lead;

  @override
  State<LeadFormScreen> createState() => _LeadFormScreenState();
}

class _LeadFormScreenState extends State<LeadFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.lead?['name'] ?? '');
  late final _email = TextEditingController(text: widget.lead?['email'] ?? '');
  late final String _savedPhone = widget.lead?['phone']?.toString() ?? '';
  late String _phoneCode;
  late final _phone = TextEditingController();
  late final _company = TextEditingController(
    text: widget.lead?['company'] ?? '',
  );
  late final _services = TextEditingController(
    text: widget.lead?['services'] ?? '',
  );
  late final _details = TextEditingController(
    text: widget.lead?['details'] ?? '',
  );
  late final _notes = TextEditingController(text: widget.lead?['notes'] ?? '');
  final _followUpCtrl = TextEditingController();
  late final _followUpNoteCtrl = TextEditingController(
    text: widget.lead?['follow_up_note']?.toString() ?? '',
  );
  late String _followUp;
  late String _followUpTime;
  late String _followUpStatus;
  late String _source;
  bool _saving = false;
  bool _dirty = false;

  bool get _isEdit => widget.lead != null;

  @override
  void initState() {
    super.initState();
    final (code, number) = _savedPhone.isEmpty
        ? ('+91', '')
        : splitPhone(_savedPhone);
    _phoneCode = code;
    _phone.text = number;
    _source = widget.lead?['source'] ?? 'manual';
    _followUp = widget.lead?['follow_up_at']?.toString() ?? '';
    _followUpTime = widget.lead?['follow_up_time']?.toString() ?? '';
    _followUpStatus = widget.lead?['follow_up_status']?.toString() ?? 'pending';
    for (final c in [
      _name,
      _email,
      _phone,
      _company,
      _services,
      _details,
      _notes,
      _followUpNoteCtrl,
    ]) {
      onTextChanged(c, () {
        if (!_dirty) setState(() => _dirty = true);
      });
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    _company.dispose();
    _services.dispose();
    _details.dispose();
    _notes.dispose();
    _followUpCtrl.dispose();
    _followUpNoteCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = {
      if (_isEdit) 'id': (widget.lead!['id'] as num).toInt(),
      'name': _name.text.trim(),
      'email': _email.text.trim(),
      'phone': _phoneValue,
      'company': _company.text.trim(),
      'services': _services.text.trim(),
      'details': _details.text.trim(),
      'notes': _notes.text.trim(),
      'follow_up_at': _followUp,
      'follow_up_time': _followUpTime,
      'follow_up_note': _followUpNoteCtrl.text.trim(),
      'follow_up_status': _followUp.isEmpty ? '' : _followUpStatus,
      'source': _isEdit ? null : _source,
    }..removeWhere((k, v) => v == null);

    try {
      if (_isEdit) {
        await ApiClient.instance.leadUpdate(payload);
      } else {
        await ApiClient.instance.leadAdd(payload);
      }
      if (!mounted) return;
      _snack(_isEdit ? 'Lead updated' : 'Lead added');
      Navigator.of(context).pop(payload);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  /// A stored number stays exactly as it is until someone edits it.
  String get _phoneValue =>
      _savedPhone.isNotEmpty &&
          splitPhone(_savedPhone) == (_phoneCode, _phone.text)
      ? _savedPhone
      : joinPhone(_phoneCode, _phone.text);

  Future<void> _pickCountry() async {
    final picked = await showPickerSheet(
      context,
      hint: 'Search country or code',
      options: [
        for (final (code, name) in countryCodes)
          PickerOption(id: code, title: name, subtitle: code),
      ],
      selectedId: _phoneCode.isEmpty ? null : _phoneCode,
      noneLabel: 'Other country',
      noneIcon: LucideIcons.globe,
    );
    if (picked == null || picked == _phoneCode || !mounted) return;
    setState(() {
      _phoneCode = picked;
      _dirty = true;
    });
  }

  Widget _countryButton() => Semantics(
    button: true,
    label: 'Country code',
    child: InkWell(
      onTap: _pickCountry,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 10, 12),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            _phoneCode.isEmpty
                ? const Icon(LucideIcons.globe, size: 18)
                : Text(_phoneCode),
            const SizedBox(width: 4),
            Icon(
              LucideIcons.chevron_down,
              size: 16,
              color: AppColors.textMuted,
            ),
          ],
        ),
      ),
    ),
  );

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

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
          title: _isEdit ? 'Edit lead' : 'Add lead',
          bottomBar: SaveBar(
            label: _isEdit ? 'Save changes' : 'Add lead',
            saving: _saving,
            onPressed: _save,
          ),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                const FormSection('Contact', first: true),
                LabeledTextField(
                  controller: _name,
                  label: 'Name',
                  hint: 'Full name',
                  required: true,
                ),
                LabeledTextField(
                  controller: _email,
                  label: 'Email',
                  hint: 'name@company.com',
                  keyboard: TextInputType.emailAddress,
                  validator: (v) {
                    final t = (v ?? '').trim();
                    if (t.isEmpty) return null;
                    return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(t)
                        ? null
                        : 'Enter a valid email';
                  },
                ),
                LabeledTextField(
                  controller: _phone,
                  label: 'Phone',
                  hint: _phoneCode.isEmpty ? '+998 90 123 4567' : '98765 43210',
                  keyboard: TextInputType.phone,
                  prefix: _countryButton(),
                  onChanged: (v) {
                    // A pasted "+44 ..." moves its code into the picker.
                    if (!v.trimLeft().startsWith('+')) return;
                    final (code, number) = splitPhone(v);
                    if (code.isEmpty || number.length < 9) return;
                    setState(() => _phoneCode = code);
                    _phone.text = number;
                  },
                  validator: (v) {
                    final t = (v ?? '').trim();
                    if (t.isEmpty) return null;
                    return RegExp(r'^[\d\s\-+().]{6,20}$').hasMatch(t)
                        ? null
                        : 'Enter a valid phone number';
                  },
                ),
                LabeledTextField(
                  controller: _company,
                  label: 'Company',
                  hint: 'Business name',
                ),
                const FormSection('Deal'),
                if (!_isEdit)
                  LabeledField(
                    label: 'Source',
                    child: ChoiceChips(
                      options: const [
                        MapEntry('manual', 'Manual'),
                        MapEntry('website', 'Website'),
                        MapEntry('cal.com', 'Cal.com'),
                        MapEntry('whatsapp', 'WhatsApp'),
                        MapEntry('other', 'Other'),
                      ],
                      value: _source,
                      onChanged: (v) => setState(() {
                        _source = v;
                        _dirty = true;
                      }),
                    ),
                  ),
                LabeledTextField(
                  controller: _services,
                  label: 'Services',
                  hint: 'Website, SEO, App…',
                ),
                LabeledTextField(
                  controller: _details,
                  label: 'Details',
                  hint: 'What they asked for',
                  maxLines: 4,
                  textInputAction: TextInputAction.newline,
                ),
                LabeledTextField(
                  controller: _notes,
                  label: 'Notes',
                  hint: 'Internal notes',
                  maxLines: 4,
                  textInputAction: TextInputAction.newline,
                ),
                const FormSection('Follow-up'),
                _followUpField(),
                LabeledTextField(
                  controller: _followUpNoteCtrl,
                  label: 'Note',
                  hint: 'Short message for future reference…',
                  maxLength: 280,
                  maxLines: 3,
                  textInputAction: TextInputAction.done,
                ),
                if (_followUp.isNotEmpty)
                  LabeledField(
                    label: 'Status',
                    child: ChoiceChips(
                      options: const [
                        MapEntry('pending', 'Pending'),
                        MapEntry('completed', 'Completed'),
                        MapEntry('rescheduled', 'Rescheduled'),
                        MapEntry('skipped', 'Skipped'),
                      ],
                      value: _followUpStatus,
                      onChanged: (v) => setState(() {
                        _followUpStatus = v;
                        _dirty = true;
                      }),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// "Fri, 4 Dec 2026 · 11:30 AM" for the combined date + time field.
  String get _followUpLabel {
    final d = DateTime.tryParse(_followUp);
    if (d == null) return '';
    final date = DateFormat('EEE, d MMM yyyy').format(d);
    return _followUpTime.isEmpty
        ? date
        : '$date · ${_formatTime(_followUpTime)}';
  }

  Widget _followUpField() {
    _followUpCtrl.text = _followUpLabel;
    return LabeledTextField(
      controller: _followUpCtrl,
      label: 'Date & time (IST)',
      hint: 'Pick a date and time',
      readOnly: true,
      onTap: _pickFollowUp,
      prefix: const Icon(LucideIcons.calendar, size: 18),
      suffix: _followUp.isEmpty
          ? null
          : IconButton(
              icon: const Icon(LucideIcons.x, size: 16),
              tooltip: 'Clear follow-up',
              onPressed: () => setState(() {
                _followUp = '';
                _followUpTime = '';
                _dirty = true;
              }),
            ),
    );
  }

  Future<void> _pickFollowUp() async {
    final parts = _followUpTime.split(':');
    final picked = await pickDateThenTime(
      context,
      initialDate: DateTime.tryParse(_followUp),
      initialTime: _followUpTime.isEmpty
          ? null
          : TimeOfDay(
              hour: int.tryParse(parts[0]) ?? 10,
              minute: int.tryParse(parts.length > 1 ? parts[1] : '') ?? 0,
            ),
      dateHelp: 'Follow-up date',
      timeHelp: 'Follow-up time (IST)',
    );
    if (picked == null || !mounted) return;
    final (date, time) = picked;
    setState(() {
      _followUp = date.toIso8601String().split('T').first;
      // Cancelling the time step keeps any time already set.
      if (time != null) {
        _followUpTime =
            '${time.hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
      }
      _dirty = true;
    });
  }

  String _formatTime(String hhmm) {
    final parts = hhmm.split(':');
    final h = int.tryParse(parts[0]) ?? 0;
    final m = parts.length > 1 ? parts[1] : '00';
    final ampm = h >= 12 ? 'PM' : 'AM';
    final h12 = h % 12 == 0 ? 12 : h % 12;
    return '$h12:$m $ampm';
  }
}
