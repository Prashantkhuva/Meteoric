import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/formatters.dart';
import '../../core/theme.dart';
import 'common.dart';
import 'filter_bar.dart';
import 'list_kit.dart';

/// Calls [onChange] only when [c]'s text changes. A raw controller listener
/// also fires on focus and cursor moves, which flagged untouched forms dirty.
void onTextChanged(TextEditingController c, VoidCallback onChange) {
  var last = c.text;
  c.addListener(() {
    if (c.text == last) return;
    last = c.text;
    onChange();
  });
}

/// Group heading inside a form (mockup "CONTACT", "DEAL").
class FormSection extends StatelessWidget {
  const FormSection(this.title, {super.key, this.first = false});

  final String title;
  final bool first;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(2, first ? 2 : 20, 2, 10),
      child: Text(
        title.toUpperCase(),
        style: TextStyle(
          color: AppColors.textFaint,
          fontSize: 11.5,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.6,
          fontFamily: 'Satoshi',
        ),
      ),
    );
  }
}

/// Label above a field (mockup `.field .lbl`), with a gap below.
class LabeledField extends StatelessWidget {
  const LabeledField({
    super.key,
    required this.label,
    required this.child,
    this.required = false,
  });

  final String label;
  final Widget child;
  final bool required;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.only(left: 2, bottom: 6),
            child: Text.rich(
              TextSpan(
                text: label,
                children: [
                  if (required)
                    TextSpan(
                      text: ' *',
                      style: TextStyle(color: AppColors.red),
                    ),
                ],
              ),
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 13,
                fontWeight: FontWeight.w700,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
          child,
        ],
      ),
    );
  }
}

/// Text field with its label above it. Validates "required" when asked.
class LabeledTextField extends StatelessWidget {
  const LabeledTextField({
    super.key,
    required this.controller,
    required this.label,
    this.hint,
    this.required = false,
    this.maxLines = 1,
    this.maxLength,
    this.keyboard,
    this.textInputAction = TextInputAction.next,
    this.validator,
    this.readOnly = false,
    this.onTap,
    this.suffix,
    this.prefix,
    this.prefixConstraints,
    this.enabled = true,
    this.onChanged,
  });

  final TextEditingController controller;
  final String label;
  final String? hint;
  final bool required;
  final int maxLines;
  final int? maxLength;
  final TextInputType? keyboard;
  final TextInputAction textInputAction;
  final FormFieldValidator<String>? validator;
  final bool readOnly;
  final VoidCallback? onTap;
  final Widget? suffix;
  final Widget? prefix;

  /// Overrides the 48 px minimum box around [prefix], e.g. a currency symbol that should sit next to the text.
  final BoxConstraints? prefixConstraints;
  final bool enabled;
  final ValueChanged<String>? onChanged;

  @override
  Widget build(BuildContext context) {
    return LabeledField(
      label: label,
      required: required,
      child: TextFormField(
        controller: controller,
        maxLines: maxLines,
        maxLength: maxLength,
        keyboardType: keyboard,
        textInputAction: textInputAction,
        readOnly: readOnly,
        onTap: onTap,
        enabled: enabled,
        onChanged: onChanged,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        validator:
            validator ??
            (required
                ? (v) => (v == null || v.trim().isEmpty)
                      ? '$label is required'
                      : null
                : null),
        decoration: InputDecoration(
          hintText: hint,
          suffixIcon: suffix,
          prefixIcon: prefix,
          prefixIconConstraints: prefixConstraints,
          counterStyle: TextStyle(fontSize: 11, color: AppColors.textFaint),
        ),
      ),
    );
  }
}

/// Single-choice chips (mockup source chips), replacing a dropdown.
class ChoiceChips extends StatelessWidget {
  const ChoiceChips({
    super.key,
    required this.options,
    required this.value,
    required this.onChanged,
  });

  /// value -> label.
  final List<MapEntry<String, String>> options;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final o in options)
          SizedBox(
            height: 34,
            child: AppChip(
              label: o.value,
              selected: o.key == value,
              onTap: () => onChanged(o.key),
            ),
          ),
      ],
    );
  }
}

/// Sticky save bar for forms: one primary button with a busy state.
class SaveBar extends StatelessWidget {
  const SaveBar({
    super.key,
    required this.label,
    required this.onPressed,
    this.saving = false,
    this.secondary,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool saving;

  /// Optional secondary action shown left of the primary button.
  final Widget? secondary;

  @override
  Widget build(BuildContext context) {
    return ActionBar(
      children: [
        ?secondary,
        AccentButton(
          onPressed: saving ? null : onPressed,
          child: saving
              ? SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AppColors.onAccent,
                  ),
                )
              : Text(label),
        ),
      ],
    );
  }
}

/// Shared "Discard changes?" dialog: Keep editing is the safe default.
Future<bool> confirmDiscard(BuildContext context) => showConfirmDialog(
  context,
  title: 'Discard changes?',
  message: 'You have unsaved changes that will be lost.',
  confirmLabel: 'Discard',
  cancelLabel: 'Keep editing',
  destructive: true,
  icon: LucideIcons.triangle_alert,
);

/// Picks a date, then a time, in one flow. Returns null when cancelled.
/// The time step may be skipped (cancel) to keep the date alone.
Future<(DateTime, TimeOfDay?)?> pickDateThenTime(
  BuildContext context, {
  DateTime? initialDate,
  TimeOfDay? initialTime,
  String dateHelp = 'Select date',
  String timeHelp = 'Select time',
  DateTime? firstDate,
  DateTime? lastDate,
}) async {
  final first = firstDate ?? DateTime(2024, 1, 1);
  final last = lastDate ?? DateTime(2030, 12, 31);
  var init = initialDate ?? DateTime.now();
  if (init.isBefore(first) || init.isAfter(last)) init = DateTime.now();
  final date = await showDatePicker(
    context: context,
    initialDate: init,
    firstDate: first,
    lastDate: last,
    helpText: dateHelp,
  );
  if (date == null || !context.mounted) return null;
  final time = await showTimePicker(
    context: context,
    initialTime: initialTime ?? const TimeOfDay(hour: 10, minute: 0),
    helpText: timeHelp,
    builder: (context, child) => MediaQuery(
      data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: false),
      child: child!,
    ),
  );
  return (date, time);
}

/// One choice in [showPickerSheet].
class PickerOption {
  const PickerOption({
    required this.id,
    required this.title,
    this.subtitle,
    this.leading,
  });

  final String id;
  final String title;
  final String? subtitle;
  final Widget? leading;
}

/// Searchable bottom-sheet picker. Returns the picked id, '' for the
/// [noneLabel] row, or null when dismissed.
Future<String?> showPickerSheet(
  BuildContext context, {
  required String hint,
  required List<PickerOption> options,
  String? selectedId,
  String? noneLabel,
  IconData noneIcon = LucideIcons.circle_x,
}) {
  return showAppSheet<String>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => _PickerSheet(
      hint: hint,
      options: options,
      selectedId: selectedId,
      noneLabel: noneLabel,
      noneIcon: noneIcon,
    ),
  );
}

class _PickerSheet extends StatefulWidget {
  const _PickerSheet({
    required this.hint,
    required this.options,
    required this.selectedId,
    required this.noneLabel,
    required this.noneIcon,
  });

  final String hint;
  final List<PickerOption> options;
  final String? selectedId;
  final String? noneLabel;
  final IconData noneIcon;

  @override
  State<_PickerSheet> createState() => _PickerSheetState();
}

class _PickerSheetState extends State<_PickerSheet> {
  final _q = TextEditingController();

  @override
  void dispose() {
    _q.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final q = _q.text.trim().toLowerCase();
    final rows = widget.options
        .where(
          (o) =>
              q.isEmpty ||
              '${o.title} ${o.subtitle ?? ''}'.toLowerCase().contains(q),
        )
        .toList();
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.75,
      maxChildSize: 0.92,
      builder: (context, scroll) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
        child: Column(
          children: [
            const SheetGrabber(),
            SearchField(
              controller: _q,
              hint: widget.hint,
              onChanged: (_) => setState(() {}),
              onClear: () => setState(_q.clear),
            ),
            const SizedBox(height: 12),
            Expanded(
              child: ListView(
                controller: scroll,
                padding: const EdgeInsets.only(bottom: 24),
                children: [
                  if (rows.isEmpty && q.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Text(
                        'Nothing matches “${_q.text.trim()}”.',
                        style: TextStyle(color: AppColors.textMuted),
                      ),
                    ),
                  ListGroup(
                    flat: true,
                    children: [
                      if (q.isEmpty && widget.noneLabel != null)
                        ListRow(
                          leading: IconTile(widget.noneIcon),
                          title: widget.noneLabel!,
                          selected: widget.selectedId == null,
                          onTap: () => Navigator.pop(context, ''),
                        ),
                      for (final o in rows)
                        ListRow(
                          leading: o.leading,
                          title: o.title,
                          subtitle: o.subtitle,
                          selected: o.id == widget.selectedId,
                          onTap: () => Navigator.pop(context, o.id),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Sum of quantity × rate over line items.
double lineItemsTotal(List<Map<String, dynamic>> items) => items.fold<double>(
  0,
  (sum, item) =>
      sum +
      ((item['quantity'] as num?)?.toDouble() ?? 1) *
          ((item['rate'] as num?)?.toDouble() ?? 0),
);

/// Editable line items card: description, qty × rate = amount, live total.
/// Rows edit the maps in [items] in place and call [onChanged].
class LineItemsCard extends StatelessWidget {
  const LineItemsCard({
    super.key,
    required this.items,
    required this.currency,
    required this.keyPrefix,
    required this.emptyText,
    required this.onChanged,
    required this.onRemove,
    this.extra = const [],
    this.total,
    this.totalLabel = 'Total',
  });

  final List<Map<String, dynamic>> items;
  final String currency;

  /// Each row is keyed `ValueKey('${keyPrefix}_$i')`.
  final String keyPrefix;
  final String emptyText;
  final VoidCallback onChanged;
  final ValueChanged<int> onRemove;

  /// Rows between the items and the total, e.g. Subtotal and Tax.
  final List<(String, double)> extra;

  /// Shown in the total row; defaults to the items' sum.
  final double? total;
  final String totalLabel;

  @override
  Widget build(BuildContext context) {
    final label = TextStyle(
      color: AppColors.textMuted,
      fontSize: 13,
      fontFamily: 'Satoshi',
    );
    return Container(
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.lgAll,
        border: Border.all(color: AppColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (items.isEmpty)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                emptyText,
                style: TextStyle(
                  color: AppColors.textFaint,
                  fontSize: 13,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) Divider(height: 1, color: AppColors.borderSoft),
            KeyedSubtree(
              key: ObjectKey(items[i]),
              child: KeyedSubtree(
                key: ValueKey('${keyPrefix}_$i'),
                child: _row(i),
              ),
            ),
          ],
          if (extra.isNotEmpty) ...[
            Divider(height: 1, color: AppColors.borderSoft),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
              child: Column(
                children: [
                  for (final e in extra)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Row(
                        children: [
                          Text(e.$1, style: label),
                          const Spacer(),
                          Text(
                            Fmt.money(e.$2, currency: currency),
                            style: label,
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
          Container(
            color: AppColors.cardRaised,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Row(
              children: [
                Text(
                  totalLabel,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    fontFamily: 'Satoshi',
                  ),
                ),
                const Spacer(),
                Text(
                  Fmt.money(total ?? lineItemsTotal(items), currency: currency),
                  style: AppText.display(
                    TextStyle(
                      color: AppColors.text,
                      fontSize: 17,
                      fontWeight: FontWeight.w600,
                    ),
                    tabular: true,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _row(int i) {
    final item = items[i];
    final amount =
        ((item['quantity'] as num?)?.toDouble() ?? 1) *
        ((item['rate'] as num?)?.toDouble() ?? 0);

    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 10, 4, 12),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: TextFormField(
                  initialValue: item['description']?.toString() ?? '',
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    hintText: 'Item description',
                    isDense: true,
                  ),
                  onChanged: (v) {
                    item['description'] = v;
                    onChanged();
                  },
                ),
              ),
              IconButton(
                tooltip: 'Remove line',
                icon: Icon(LucideIcons.x, size: 16, color: AppColors.textFaint),
                onPressed: () => onRemove(i),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              SizedBox(
                width: 72,
                child: TextFormField(
                  initialValue: '${item['quantity'] ?? 1}',
                  keyboardType: TextInputType.number,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    labelText: 'Qty',
                    isDense: true,
                  ),
                  onChanged: (v) {
                    item['quantity'] = num.tryParse(v) ?? 1;
                    onChanged();
                  },
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: Text('×', style: TextStyle(color: AppColors.textMuted)),
              ),
              Expanded(
                child: TextFormField(
                  initialValue: '${item['rate'] ?? 0}',
                  keyboardType: TextInputType.number,
                  textInputAction: TextInputAction.done,
                  decoration: const InputDecoration(
                    labelText: 'Rate',
                    isDense: true,
                  ),
                  onChanged: (v) {
                    item['rate'] = num.tryParse(v) ?? 0;
                    onChanged();
                  },
                ),
              ),
              const SizedBox(width: 10),
              ConstrainedBox(
                constraints: const BoxConstraints(minWidth: 84),
                child: Text(
                  Fmt.money(amount, currency: currency),
                  textAlign: TextAlign.right,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ),
              const SizedBox(width: 10),
            ],
          ),
        ],
      ),
    );
  }
}
