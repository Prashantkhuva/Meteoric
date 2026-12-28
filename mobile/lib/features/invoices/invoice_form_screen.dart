import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:intl/intl.dart';

import '../../core/api_client.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';

class InvoiceFormScreen extends StatefulWidget {
  const InvoiceFormScreen({
    super.key,
    this.invoice,
    this.initialClientId,
    this.initialProjectId,
  });

  final Map<String, dynamic>? invoice;

  /// Start a new invoice for this client (and project), e.g. from the client page.
  final String? initialClientId;
  final String? initialProjectId;

  @override
  State<InvoiceFormScreen> createState() => _InvoiceFormScreenState();
}

class _InvoiceFormScreenState extends State<InvoiceFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _notes = TextEditingController(
    text: widget.invoice?['notes'] ?? '',
  );
  late final _terms = TextEditingController(
    text: widget.invoice?['terms'] ?? '',
  );

  String? _clientId;
  String? _proposalId;
  String? _bankAccountId;
  String? _projectId;
  String _currency = 'INR';
  late final _taxCtrl = TextEditingController(
    text: _fmtNum(widget.invoice?['tax']),
  );
  String? _dueDate;
  List<Map<String, dynamic>> _items = [];
  bool _saving = false;
  bool _dirty = false;

  bool _clientsLoaded = false;
  List<Map<String, dynamic>> _clients = [];
  String? _clientsError;

  List<Map<String, dynamic>> _proposals = [];
  List<Map<String, dynamic>> _projects = [];

  List<Map<String, dynamic>> _banks = [];

  bool get _isEdit => widget.invoice != null;

  @override
  void initState() {
    super.initState();
    _clientId =
        widget.invoice?['client_id']?.toString() ?? widget.initialClientId;
    _proposalId = widget.invoice?['proposal_id']?.toString();
    _bankAccountId = widget.invoice?['bank_account_id']?.toString();
    _projectId =
        widget.invoice?['project_id']?.toString() ?? widget.initialProjectId;
    _currency = widget.invoice?['currency']?.toString() ?? 'INR';
    _dueDate = widget.invoice?['due_date']?.toString();
    final items = widget.invoice?['items'];
    _items = List.of(parseJsonList(items));
    _loadRefs();
    for (final c in [_notes, _terms]) {
      onTextChanged(c, _markDirty);
    }
    // Tax feeds the live total, so rebuild on every change.
    onTextChanged(_taxCtrl, () => setState(() => _dirty = true));
  }

  @override
  void dispose() {
    _notes.dispose();
    _terms.dispose();
    _taxCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadRefs() async {
    setState(() {
      _clientsError = null;
    });
    try {
      final clients = await ApiClient.instance.clientsSimple();
      final banks = await ApiClient.instance.bankAccountsList();
      final proposals = await ApiClient.instance.proposalsList({
        'page': 1,
        'pageSize': 100,
      });
      final projects = await ApiClient.instance.projectsList({
        'page': 1,
        'pageSize': 100,
      });
      if (mounted) {
        setState(() {
          _clients = ((clients['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _banks = ((banks['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _proposals = ((proposals['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _projects = ((projects['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _clientsLoaded = true;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _clientsError = err.toString();
          _clientsLoaded = true;
        });
      }
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = {
      if (_isEdit) 'id': (widget.invoice!['id'] as num).toInt(),
      'client_id': _clientId != null ? int.tryParse(_clientId!) : null,
      'proposal_id': _proposalId != null ? int.tryParse(_proposalId!) : null,
      'bank_account_id': _bankAccountId != null
          ? int.tryParse(_bankAccountId!)
          : null,
      'project_id': _projectId != null ? int.tryParse(_projectId!) : null,
      'items': _items,
      'tax': _taxValue,
      'currency': _currency,
      'notes': _notes.text.trim(),
      'terms': _terms.text.trim(),
      'due_date': _dueDate,
    };

    try {
      if (_isEdit) {
        await ApiClient.instance.invoiceUpdate(payload);
      } else {
        await ApiClient.instance.invoiceCreate(payload);
      }
      if (!mounted) return;
      _snack(_isEdit ? 'Invoice updated' : 'Invoice created');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _markDirty() {
    if (!_dirty) setState(() => _dirty = true);
  }

  static String _fmtNum(Object? v) {
    final n = v is num ? v : num.tryParse('${v ?? ''}');
    if (n == null || n == 0) return '';
    return n == n.roundToDouble() ? '${n.toInt()}' : '$n';
  }

  num get _taxValue => num.tryParse(_taxCtrl.text.trim()) ?? 0;

  double get _subtotal => lineItemsTotal(_items);

  double get _total => _subtotal + _taxValue.toDouble();

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  Future<void> _pickDueDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _dueDate != null ? DateTime.tryParse(_dueDate!) ?? now : now,
      firstDate: now.subtract(const Duration(days: 365)),
      lastDate: now.add(const Duration(days: 3650)),
      helpText: 'Due date',
    );
    if (picked != null && mounted) {
      setState(() {
        _dueDate = picked.toIso8601String().split('T').first;
        _dirty = true;
      });
    }
  }

  void _addItem() {
    setState(() {
      _items.add({'description': '', 'quantity': 1, 'rate': 0});
      _dirty = true;
    });
  }

  void _removeItem(int i) {
    setState(() {
      _items.removeAt(i);
      _dirty = true;
    });
  }

  Map<String, dynamic>? _find(List<Map<String, dynamic>> rows, String? id) {
    if (id == null) return null;
    for (final r in rows) {
      if ('${r['id']}' == id) return r;
    }
    return null;
  }

  /// Opens a searchable picker; '' clears the link.
  Future<void> _pick({
    required String hint,
    required List<PickerOption> options,
    required String? selected,
    required String noneLabel,
    required void Function(String?) apply,
  }) async {
    final picked = await showPickerSheet(
      context,
      hint: hint,
      options: options,
      selectedId: selected,
      noneLabel: noneLabel,
    );
    if (picked == null || !mounted) return;
    setState(() {
      apply(picked.isEmpty ? null : picked);
      _dirty = true;
    });
  }

  static String _bankName(Map<String, dynamic> b) =>
      '${b['label'] ?? b['bank_name'] ?? 'Account #${b['id']}'}';

  static String? _bankSub(Map<String, dynamic> b) {
    final n = '${b['account_number'] ?? ''}';
    final tail = n.length > 4 ? '•••• ${n.substring(n.length - 4)}' : n;
    final parts = [
      if (tail.isNotEmpty) tail,
      if (b['is_default'] == true) 'Default',
    ];
    return parts.isEmpty ? null : parts.join(' · ');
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
          title: _isEdit ? 'Edit invoice' : 'New invoice',
          bottomBar: _totalBar(),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                const FormSection('Bill', first: true),
                _refsField(),
                const SizedBox(height: 18),
                _labelRow(
                  'Line items',
                  TextButton.icon(
                    onPressed: _addItem,
                    icon: const Icon(LucideIcons.plus, size: 15),
                    label: const Text('Add item'),
                  ),
                ),
                LineItemsCard(
                  items: _items,
                  currency: _currency,
                  keyPrefix: 'item',
                  emptyText: 'No line items yet. Add what you are billing for.',
                  onChanged: () => setState(() => _dirty = true),
                  onRemove: _removeItem,
                  extra: [
                    if (_taxValue != 0) ...[
                      ('Subtotal', _subtotal),
                      ('Tax', _taxValue.toDouble()),
                    ],
                  ],
                  total: _total,
                ),
                const SizedBox(height: 16),
                LabeledField(
                  label: 'Currency',
                  child: SegmentedPicker(
                    options: const [
                      MapEntry('INR', '₹ INR'),
                      MapEntry('USD', '\$ USD'),
                      MapEntry('EUR', '€ EUR'),
                      MapEntry('GBP', '£ GBP'),
                      MapEntry('AED', 'AED'),
                    ],
                    value: _currency,
                    onChanged: (v) => setState(() {
                      _currency = v;
                      _dirty = true;
                    }),
                  ),
                ),
                _dueField(),
                LabeledTextField(
                  controller: _taxCtrl,
                  label: 'Tax amount',
                  hint: '0',
                  keyboard: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                ),
                const FormSection('Notes'),
                LabeledTextField(
                  controller: _notes,
                  label: 'Notes',
                  hint: 'Shown on the invoice',
                  maxLines: 3,
                  textInputAction: TextInputAction.newline,
                ),
                LabeledTextField(
                  controller: _terms,
                  label: 'Terms',
                  hint: 'e.g. Pay within 15 days',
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

  /// Sticky bar: live total on the left, save on the right.
  Widget _totalBar() {
    return ActionBar(
      children: [
        Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              _taxValue != 0 ? 'Total incl. tax' : 'Total',
              style: TextStyle(
                color: AppColors.textFaint,
                fontSize: 12,
                fontWeight: FontWeight.w600,
                fontFamily: 'Satoshi',
              ),
            ),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(
                Fmt.money(_total, currency: _currency),
                style: AppText.display(
                  TextStyle(
                    color: AppColors.text,
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                  tabular: true,
                ),
              ),
            ),
          ],
        ),
        AccentButton(
          onPressed: _saving ? null : _save,
          child: _saving
              ? SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AppColors.onAccent,
                  ),
                )
              : Text(_isEdit ? 'Save changes' : 'Create invoice'),
        ),
      ],
    );
  }

  Widget _dueField() {
    final due = _dueDate == null ? null : DateTime.tryParse(_dueDate!);
    return LabeledField(
      label: 'Due date',
      child: InkWell(
        onTap: _pickDueDate,
        borderRadius: AppRadius.inputAll,
        child: InputDecorator(
          decoration: InputDecoration(
            prefixIcon: Icon(LucideIcons.calendar, size: 17),
            suffixIcon: _dueDate == null
                ? null
                : IconButton(
                    tooltip: 'Clear due date',
                    icon: Icon(LucideIcons.x, size: 16),
                    onPressed: () => setState(() {
                      _dueDate = null;
                      _dirty = true;
                    }),
                  ),
          ),
          child: Text(
            due == null
                ? (_dueDate ?? 'Not set')
                : DateFormat('EEE, d MMM yyyy').format(due),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: _dueDate == null ? AppColors.textFaint : AppColors.text,
              fontSize: 14,
              fontFamily: 'Satoshi',
            ),
          ),
        ),
      ),
    );
  }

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

  Widget _refsField() {
    if (_clientsError != null) {
      return Row(
        children: [
          Expanded(
            child: Text(
              'Could not load clients and accounts: $_clientsError',
              style: TextStyle(
                color: AppColors.red,
                fontSize: 12,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
          TextButton(onPressed: _loadRefs, child: const Text('Retry')),
        ],
      );
    }
    if (!_clientsLoaded) {
      return SkeletonLoader(
        child: Container(
          height: 180,
          decoration: BoxDecoration(
            color: AppColors.inputFillDark,
            borderRadius: AppRadius.lgAll,
            border: Border.all(color: AppColors.border),
          ),
        ),
      );
    }

    final client = _find(_clients, _clientId);
    final proposal = _find(_proposals, _proposalId);
    final bank = _find(_banks, _bankAccountId);
    final project = _find(_projects, _projectId);
    // Only this client's projects; changing client clears a stale pick.
    final clientProjects = [
      for (final p in _projects)
        if (_clientId == null || '${p['client_id']}' == _clientId) p,
    ];
    final chevron = Icon(
      LucideIcons.chevron_right,
      size: 17,
      color: AppColors.textFaint,
    );

    return ListGroup(
      children: [
        ListRow(
          leading: client == null
              ? IconTile(LucideIcons.building)
              : Avatar('${client['name'] ?? '?'}'),
          title: client == null ? 'Choose a client' : '${client['name']}',
          subtitle: client == null
              ? 'Who this invoice is for'
              : '${client['company'] ?? client['email'] ?? 'Client'}',
          trailing: chevron,
          onTap: () => _pick(
            hint: 'Search clients',
            selected: _clientId,
            noneLabel: 'No client linked',
            apply: (v) => _clientId = v,
            options: [
              for (final c in _clients)
                PickerOption(
                  id: '${c['id']}',
                  title: '${c['name'] ?? '—'}',
                  subtitle: '${c['company'] ?? c['email'] ?? ''}',
                  leading: Avatar('${c['name'] ?? '?'}'),
                ),
            ],
          ),
        ),
        ListRow(
          leading: IconTile(LucideIcons.file_text),
          title: proposal == null
              ? 'Link a proposal'
              : '${proposal['title'] ?? 'Proposal #${proposal['id']}'}',
          subtitle: proposal == null ? 'Optional' : 'Proposal',
          trailing: chevron,
          onTap: () => _pick(
            hint: 'Search proposals',
            selected: _proposalId,
            noneLabel: 'No proposal linked',
            apply: (v) => _proposalId = v,
            options: [
              for (final p in _proposals)
                PickerOption(
                  id: '${p['id']}',
                  title: '${p['title'] ?? 'Proposal #${p['id']}'}',
                  subtitle: '${p['status'] ?? ''}',
                  leading: IconTile(LucideIcons.file_text),
                ),
            ],
          ),
        ),
        ListRow(
          leading: IconTile(LucideIcons.folder_kanban),
          title: project == null
              ? 'Link a project'
              : '${project['name'] ?? 'Project #${project['id']}'}',
          subtitle: project == null
              ? 'Payments here complete the project'
              : 'Project · ${project['status'] ?? ''}',
          trailing: chevron,
          onTap: () => _pick(
            hint: 'Search projects',
            selected: _projectId,
            noneLabel: 'No project linked',
            apply: (v) => _projectId = v,
            options: [
              for (final p in clientProjects)
                PickerOption(
                  id: '${p['id']}',
                  title: '${p['name'] ?? 'Project #${p['id']}'}',
                  subtitle: '${p['status'] ?? ''}',
                  leading: IconTile(LucideIcons.folder_kanban),
                ),
            ],
          ),
        ),
        ListRow(
          leading: IconTile(LucideIcons.landmark),
          title: bank == null ? 'Pay into' : _bankName(bank),
          subtitle: bank == null ? 'Choose a bank account' : _bankSub(bank),
          trailing: chevron,
          onTap: () => _pick(
            hint: 'Search accounts',
            selected: _bankAccountId,
            noneLabel: 'No bank account',
            apply: (v) => _bankAccountId = v,
            options: [
              for (final b in _banks)
                PickerOption(
                  id: '${b['id']}',
                  title: _bankName(b),
                  subtitle: _bankSub(b),
                  leading: IconTile(LucideIcons.landmark),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
