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

class ProjectFormScreen extends StatefulWidget {
  const ProjectFormScreen({super.key, this.project, this.initialClientId});

  final Map<String, dynamic>? project;

  /// Start a new project for this client, e.g. from the client page.
  final String? initialClientId;

  @override
  State<ProjectFormScreen> createState() => _ProjectFormScreenState();
}

class _ProjectFormScreenState extends State<ProjectFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.project?['name'] ?? '');
  late final _description = TextEditingController(
    text: widget.project?['description'] ?? '',
  );
  late final _services = TextEditingController(
    text: widget.project?['services'] ?? '',
  );
  late final _budget = TextEditingController(
    text: widget.project?['budget']?.toString() ?? '',
  );
  late final _notes = TextEditingController(
    text: widget.project?['notes'] ?? '',
  );

  String? _clientId;
  String _currency = 'INR';
  String? _startDate;
  String? _deadline;
  bool _saving = false;
  bool _dirty = false;

  bool _clientsLoaded = false;
  List<Map<String, dynamic>> _clients = [];
  String? _clientsError;

  bool get _isEdit => widget.project != null;

  @override
  void initState() {
    super.initState();
    _clientId =
        widget.project?['client_id']?.toString() ?? widget.initialClientId;
    _currency = widget.project?['currency']?.toString() ?? 'INR';
    _startDate = widget.project?['start_date']?.toString();
    _deadline = widget.project?['deadline']?.toString();
    _loadClients();
    for (final c in [_name, _description, _services, _budget, _notes]) {
      onTextChanged(c, () {
        if (!_dirty) setState(() => _dirty = true);
      });
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _description.dispose();
    _services.dispose();
    _budget.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _loadClients() async {
    setState(() {
      _clientsError = null;
    });
    try {
      final res = await ApiClient.instance.clientsSimple();
      if (mounted) {
        setState(() {
          _clients = ((res['data'] as List?) ?? const [])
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

  Future<void> _pickDate(String field) async {
    final current = field == 'start' ? _startDate : _deadline;
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: current != null ? DateTime.tryParse(current) ?? now : now,
      firstDate: now.subtract(const Duration(days: 365)),
      lastDate: now.add(const Duration(days: 3650)),
      helpText: field == 'start' ? 'Start date' : 'Deadline',
    );
    if (picked != null && mounted) {
      setState(() {
        final iso = picked.toIso8601String().split('T').first;
        if (field == 'start') {
          _startDate = iso;
        } else {
          _deadline = iso;
        }
        _dirty = true;
      });
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);

    final payload = {
      if (_isEdit) 'id': (widget.project!['id'] as num).toInt(),
      'client_id': _clientId != null ? int.tryParse(_clientId!) : null,
      'name': _name.text.trim(),
      'description': _description.text.trim(),
      'services': _services.text.trim(),
      'budget': num.tryParse(_budget.text.trim()),
      'currency': _currency,
      'start_date': _startDate,
      'deadline': _deadline,
      'notes': _notes.text.trim(),
    };

    try {
      if (_isEdit) {
        await ApiClient.instance.projectUpdate(payload);
      } else {
        await ApiClient.instance.projectCreate(payload);
      }
      if (!mounted) return;
      _snack(_isEdit ? 'Project updated' : 'Project created');
      Map<String, dynamic>? client;
      for (final c in _clients) {
        if ('${c['id']}' == _clientId) client = c;
      }
      // Detail screen merges this so it shows the edit without a refetch.
      Navigator.of(context)
          .pop(<String, dynamic>{...payload, 'client': client});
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

  Future<void> _pickClient() async {
    final picked = await showPickerSheet(
      context,
      hint: 'Search clients',
      selectedId: _clientId,
      noneLabel: 'No client linked',
      options: [
        for (final c in _clients)
          PickerOption(
            id: '${c['id']}',
            title: '${c['name'] ?? '—'}',
            subtitle: '${c['company'] ?? c['email'] ?? ''}',
            leading: Avatar('${c['name'] ?? '?'}'),
          ),
      ],
    );
    if (picked == null || !mounted) return;
    setState(() {
      _clientId = picked.isEmpty ? null : picked;
      _dirty = true;
    });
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
          title: _isEdit ? 'Edit project' : 'New project',
          bottomBar: SaveBar(
            label: _isEdit ? 'Save changes' : 'Create project',
            saving: _saving,
            onPressed: _save,
          ),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                LabeledTextField(
                  controller: _name,
                  label: 'Project name',
                  hint: 'e.g. Website redesign',
                  required: true,
                ),
                LabeledField(label: 'Client', child: _clientField()),
                LabeledTextField(
                  controller: _services,
                  label: 'Services',
                  hint: 'e.g. Design, development, SEO',
                ),
                LabeledTextField(
                  controller: _description,
                  label: 'Description',
                  hint: 'What is being built',
                  maxLines: 3,
                  textInputAction: TextInputAction.newline,
                ),
                const FormSection('Schedule & budget'),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: _dateField(
                        'Start',
                        _startDate,
                        () => _pickDate('start'),
                        () => setState(() {
                          _startDate = null;
                          _dirty = true;
                        }),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _dateField(
                        'Deadline',
                        _deadline,
                        () => _pickDate('deadline'),
                        () => setState(() {
                          _deadline = null;
                          _dirty = true;
                        }),
                      ),
                    ),
                  ],
                ),
                LabeledField(
                  label: 'Currency',
                  child: SegmentedPicker(
                    options: const [
                      MapEntry('INR', '₹ INR'),
                      MapEntry('USD', '\$ USD'),
                      MapEntry('EUR', '€ EUR'),
                      MapEntry('GBP', '£ GBP'),
                      MapEntry('AUD', 'A\$ AUD'),
                    ],
                    value: _currency,
                    onChanged: (v) => setState(() {
                      _currency = v;
                      _dirty = true;
                    }),
                  ),
                ),
                LabeledTextField(
                  controller: _budget,
                  label: 'Budget',
                  hint: '0',
                  keyboard: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  prefixConstraints: const BoxConstraints(
                    minWidth: 0,
                    minHeight: 0,
                  ),
                  prefix: Padding(
                    padding: const EdgeInsets.only(left: 16, right: 4),
                    child: Text(
                      Fmt.symbol(_currency),
                      // Same font and line height as the typed amount, so the symbol sits on its baseline.
                      strutStyle: const StrutStyle(
                        fontFamily: 'Satoshi',
                        fontSize: 15,
                        forceStrutHeight: true,
                      ),
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        fontFamily: 'Satoshi',
                        fontFamilyFallback: AppText.fallback,
                      ),
                    ),
                  ),
                ),
                LabeledTextField(
                  controller: _notes,
                  label: 'Notes',
                  hint: 'Anything the team should know',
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

  Widget _clientField() {
    if (_clientsError != null) {
      return Row(
        children: [
          Expanded(
            child: Text(
              'Could not load clients: $_clientsError',
              style: TextStyle(
                color: AppColors.red,
                fontSize: 12,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
          TextButton(onPressed: _loadClients, child: const Text('Retry')),
        ],
      );
    }
    if (!_clientsLoaded) {
      return SkeletonLoader(
        child: Container(
          height: 64,
          decoration: BoxDecoration(
            color: AppColors.inputFillDark,
            borderRadius: AppRadius.lgAll,
          ),
        ),
      );
    }
    Map<String, dynamic>? client;
    for (final c in _clients) {
      if ('${c['id']}' == _clientId) client = c;
    }
    return ListGroup(
      children: [
        ListRow(
          leading: client == null
              ? IconTile(LucideIcons.building)
              : Avatar('${client['name'] ?? '?'}'),
          title: client == null ? 'Choose a client' : '${client['name']}',
          subtitle: client == null
              ? 'Optional'
              : '${client['company'] ?? client['email'] ?? 'Client'}',
          trailing: Icon(
            LucideIcons.chevron_right,
            size: 17,
            color: AppColors.textFaint,
          ),
          onTap: _pickClient,
        ),
      ],
    );
  }

  Widget _dateField(
    String label,
    String? value,
    VoidCallback onTap,
    VoidCallback onClear,
  ) {
    final d = value == null ? null : DateTime.tryParse(value);
    return LabeledField(
      label: label,
      child: InkWell(
        onTap: onTap,
        borderRadius: AppRadius.inputAll,
        child: InputDecorator(
          decoration: InputDecoration(
            suffixIcon: value == null
                ? const Icon(LucideIcons.calendar, size: 17)
                : IconButton(
                    tooltip: 'Clear $label',
                    icon: const Icon(LucideIcons.x, size: 16),
                    onPressed: onClear,
                  ),
          ),
          child: Text(
            d == null ? (value ?? 'Not set') : DateFormat('d MMM yy').format(d),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: value == null ? AppColors.textFaint : AppColors.text,
              fontSize: 14,
              fontFamily: 'Satoshi',
            ),
          ),
        ),
      ),
    );
  }
}
