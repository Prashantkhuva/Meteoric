import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/app_version.dart';
import '../../core/config.dart';
import '../../core/device_info.dart';
import '../../core/supabase.dart';
import '../../core/toast.dart';
import '../../core/theme.dart';
import '../../shared/widgets/form_kit.dart';

class ReportIssueScreen extends StatefulWidget {
  const ReportIssueScreen({super.key});

  @override
  State<ReportIssueScreen> createState() => _ReportIssueScreenState();
}

class _ReportIssueScreenState extends State<ReportIssueScreen> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  String _type = 'bug';
  bool _submitting = false;
  bool _dirty = false;

  static const _types = [
    ('bug', 'Bug', LucideIcons.bug),
    ('suggestion', 'Suggestion', LucideIcons.lightbulb),
    ('feedback', 'Feedback', LucideIcons.message_circle),
  ];

  @override
  void initState() {
    super.initState();
    for (final c in [_titleCtrl, _descCtrl]) {
      onTextChanged(c, () {
        if (!_dirty) setState(() => _dirty = true);
      });
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);

    try {
      final token = AuthService.accessToken;
      if (token == null) throw Exception('Not authenticated');

      final body = {
        'type': 'manual',
        'issueType': _type,
        'title': _titleCtrl.text.trim(),
        'description': _descCtrl.text.trim(),
        'version': AppVersion.version,
        'patch': AppVersion.patch,
        'platform': Theme.of(context).platform.toString().split('.').last,
        'osVersion': DeviceInfo.osVersion,
        'model': DeviceInfo.model,
        'sdk': DeviceInfo.sdkInt,
      };

      final res = await http.post(
        Uri.parse('${AppConfig.apiBaseUrl}/api/admin/report-issue'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $token',
        },
        body: jsonEncode(body),
      );

      final json = jsonDecode(res.body) as Map<String, dynamic>;
      if (res.statusCode == 200 && json['success'] == true) {
        if (mounted) {
          Toast.success(context, 'Report sent. Thank you.');
          Navigator.of(context).pop();
        }
      } else {
        throw Exception(json['error'] ?? 'Submission failed');
      }
    } catch (e) {
      if (mounted) {
        Toast.error(context, 'Failed: $e');
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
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
        child: Scaffold(
          appBar: AppBar(titleSpacing: 0, title: const Text('Report an issue')),
          bottomNavigationBar: SaveBar(
            label: 'Send report',
            saving: _submitting,
            onPressed: _submit,
          ),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                const FormSection('What kind of issue?', first: true),
                Row(
                  children: [
                    for (final (i, t) in _types.indexed) ...[
                      if (i > 0) const SizedBox(width: 10),
                      Expanded(
                        child: _TypeCard(
                          icon: t.$3,
                          label: t.$2,
                          selected: _type == t.$1,
                          onTap: () => setState(() => _type = t.$1),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 20),
                LabeledTextField(
                  controller: _titleCtrl,
                  label: 'Title',
                  hint: 'Short summary',
                  required: true,
                ),
                LabeledTextField(
                  controller: _descCtrl,
                  label: 'Description',
                  hint: 'What happened? What did you expect?',
                  maxLines: 6,
                  required: true,
                  textInputAction: TextInputAction.newline,
                ),
                Row(
                  children: [
                    Icon(
                      LucideIcons.smartphone,
                      size: 14,
                      color: AppColors.textFaint,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        'Sent with v${AppVersion.version} (patch ${AppVersion.patch}) · ${DeviceInfo.summary}',
                        style: TextStyle(
                          color: AppColors.textFaint,
                          fontSize: 12,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TypeCard extends StatelessWidget {
  const _TypeCard({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final fg = selected ? AppColors.accent : AppColors.textMuted;
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      child: Material(
        color: selected ? AppColors.accentSoft : AppColors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(
            color: selected ? AppColors.accent : AppColors.border,
            width: selected ? 1.5 : 1,
          ),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () {
            Haptic.tap();
            onTap();
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 6),
            child: Column(
              children: [
                Icon(icon, size: 22, color: fg),
                const SizedBox(height: 8),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: selected ? AppColors.text : AppColors.textMuted,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
