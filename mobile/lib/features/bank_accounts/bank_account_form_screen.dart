import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/list_kit.dart';

const _currencies = ['INR', 'USD', 'EUR', 'GBP', 'AUD'];

class BankAccountFormScreen extends StatefulWidget {
  const BankAccountFormScreen({super.key, this.account});

  final Map<String, dynamic>? account;

  @override
  State<BankAccountFormScreen> createState() => _BankAccountFormScreenState();
}

class _BankAccountFormScreenState extends State<BankAccountFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _label = TextEditingController(
    text: widget.account?['label'] ?? '',
  );
  late final _bankName = TextEditingController(
    text: widget.account?['bank_name'] ?? '',
  );
  late final _accountHolder = TextEditingController(
    text: widget.account?['account_holder'] ?? '',
  );
  late final _accountNumber = TextEditingController(
    text: widget.account?['account_number'] ?? '',
  );
  late final _iban = TextEditingController(text: widget.account?['iban'] ?? '');
  late final _swift = TextEditingController(
    text: widget.account?['swift'] ?? '',
  );
  late final _routingNumber = TextEditingController(
    text: widget.account?['routing_number'] ?? '',
  );
  late final _country = TextEditingController(
    text: widget.account?['country'] ?? '',
  );
  late final _upiId = TextEditingController(
    text: widget.account?['upi_id'] ?? '',
  );
  late String _currency = widget.account?['currency']?.toString() ?? 'INR';
  late bool _isDefault = widget.account?['is_default'] == true;
  bool _saving = false;
  bool _dirty = false;

  bool get _isEdit => widget.account != null;

  @override
  void initState() {
    super.initState();
    for (final c in [
      _label,
      _bankName,
      _accountHolder,
      _accountNumber,
      _iban,
      _swift,
      _routingNumber,
      _country,
      _upiId,
    ]) {
      onTextChanged(c, () {
        if (!_dirty) setState(() => _dirty = true);
      });
    }
  }

  @override
  void dispose() {
    _label.dispose();
    _bankName.dispose();
    _accountHolder.dispose();
    _accountNumber.dispose();
    _iban.dispose();
    _swift.dispose();
    _routingNumber.dispose();
    _country.dispose();
    _upiId.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = {
      if (_isEdit) 'id': (widget.account!['id'] as num).toInt(),
      'label': _label.text.trim(),
      'bank_name': _bankName.text.trim(),
      'account_holder': _accountHolder.text.trim(),
      'account_number': _accountNumber.text.trim(),
      'iban': _iban.text.trim(),
      'swift': _swift.text.trim(),
      'routing_number': _routingNumber.text.trim(),
      'currency': _currency,
      'country': _country.text.trim(),
      if (_currency == 'INR') 'upi_id': _upiId.text.trim(),
      'is_default': _isDefault,
    };

    try {
      if (_isEdit) {
        await ApiClient.instance.bankAccountUpdate(payload);
      } else {
        await ApiClient.instance.bankAccountCreate(payload);
      }
      if (!mounted) return;
      _snack(_isEdit ? 'Bank account updated' : 'Bank account added');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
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
        child: Scaffold(
          appBar: AppBar(
            titleSpacing: 0,
            leading: IconButton(
              tooltip: 'Close',
              icon: Icon(LucideIcons.x, size: 22, color: AppColors.text),
              onPressed: () => Navigator.maybePop(context),
            ),
            title: Text(_isEdit ? 'Edit bank account' : 'Add bank account'),
          ),
          bottomNavigationBar: SaveBar(
            label: _isEdit ? 'Save changes' : 'Add account',
            saving: _saving,
            onPressed: _save,
          ),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                const FormSection('Account', first: true),
                LabeledTextField(
                  controller: _label,
                  label: 'Label',
                  hint: 'e.g. Primary INR',
                  required: true,
                ),
                LabeledTextField(
                  controller: _accountHolder,
                  label: 'Account holder',
                  hint: 'Name on the account',
                  required: true,
                ),
                LabeledTextField(
                  controller: _bankName,
                  label: 'Bank name',
                  hint: 'e.g. HDFC Bank',
                ),
                LabeledTextField(
                  controller: _accountNumber,
                  label: 'Account number',
                  keyboard: TextInputType.number,
                ),
                const FormSection('Currency & country'),
                LabeledField(
                  label: 'Currency',
                  child: SegmentedPicker(
                    options: [for (final c in _currencies) MapEntry(c, c)],
                    value: _currency,
                    onChanged: (v) => setState(() {
                      _currency = v;
                      _dirty = true;
                    }),
                  ),
                ),
                LabeledTextField(
                  controller: _country,
                  label: 'Country',
                  hint: 'e.g. India',
                ),
                const FormSection('Transfer details'),
                if (_currency == 'INR')
                  LabeledTextField(
                    controller: _upiId,
                    label: 'UPI ID',
                    hint: 'name@bank',
                  ),
                LabeledTextField(
                  controller: _swift,
                  label: 'SWIFT / BIC',
                  hint: 'For international transfers',
                ),
                LabeledTextField(controller: _iban, label: 'IBAN'),
                LabeledTextField(
                  controller: _routingNumber,
                  label: 'Routing number',
                  keyboard: TextInputType.number,
                  textInputAction: TextInputAction.done,
                ),
                const SizedBox(height: 6),
                ListGroup(
                  children: [
                    Material(
                      type: MaterialType.transparency,
                      child: SwitchListTile.adaptive(
                        value: _isDefault,
                        onChanged: (v) => setState(() {
                          _isDefault = v;
                          _dirty = true;
                        }),
                        title: Text(
                          'Default account',
                          style: TextStyle(
                            color: AppColors.text,
                            fontSize: 14.5,
                            fontWeight: FontWeight.w700,
                            fontFamily: 'Satoshi',
                          ),
                        ),
                        subtitle: Text(
                          'New invoices pay into this account',
                          style: TextStyle(
                            color: AppColors.textMuted,
                            fontSize: 12.5,
                            fontFamily: 'Satoshi',
                          ),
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
