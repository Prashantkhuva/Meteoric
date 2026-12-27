import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/form_kit.dart';
import 'client_detail_screen.dart';

class ClientFormScreen extends StatefulWidget {
  const ClientFormScreen({super.key, this.client});

  final Map<String, dynamic>? client;

  @override
  State<ClientFormScreen> createState() => _ClientFormScreenState();
}

class _ClientFormScreenState extends State<ClientFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.client?['name'] ?? '');
  late final _email = TextEditingController(
    text: widget.client?['email'] ?? '',
  );
  late final _phone = TextEditingController(
    text: widget.client?['phone'] ?? '',
  );
  late final _company = TextEditingController(
    text: widget.client?['company'] ?? '',
  );
  bool _saving = false;
  bool _dirty = false;

  bool get _isEdit => widget.client != null;

  @override
  void initState() {
    super.initState();
    for (final c in [_name, _email, _phone, _company]) {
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
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = {
      if (_isEdit) 'id': (widget.client!['id'] as num).toInt(),
      'name': _name.text.trim(),
      'email': _email.text.trim(),
      'phone': _phone.text.trim(),
      'company': _company.text.trim(),
    };

    try {
      if (_isEdit) {
        await ApiClient.instance.clientUpdate(payload);
      } else {
        await ApiClient.instance.clientAdd(payload);
      }
      if (!mounted) return;
      _snack(_isEdit ? 'Client updated' : 'Client added');
      Navigator.of(context).pop(true);
    } catch (err) {
      // Duplicate email: the server names the client that already has it.
      final existingId = err is ApiException
          ? (err.data?['existingClientId'] as num?)?.toInt()
          : null;
      if (mounted && existingId != null) {
        Toast.error(
          context,
          (err as ApiException).message,
          action: 'Open client',
          onAction: () => Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => ClientDetailScreen(client: {'id': existingId}),
            ),
          ),
        );
      } else if (mounted) {
        _snack(err.toString(), isError: true);
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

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
          title: _isEdit ? 'Edit client' : 'New client',
          bottomBar: SaveBar(
            label: _isEdit ? 'Save changes' : 'Add client',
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
                  hint: 'e.g. Riya Kapoor',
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
                  hint: '+91 98765 43210',
                  keyboard: TextInputType.phone,
                  validator: (v) {
                    final t = (v ?? '').trim();
                    if (t.isEmpty) return null;
                    return RegExp(r'^[\d\s\-+().]{6,20}$').hasMatch(t)
                        ? null
                        : 'Enter a valid phone number';
                  },
                ),
                const FormSection('Business'),
                LabeledTextField(
                  controller: _company,
                  label: 'Company',
                  hint: 'e.g. Kapoor Dental Clinic',
                  textInputAction: TextInputAction.done,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
