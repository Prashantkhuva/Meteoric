import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';
import 'common.dart';
import 'list_kit.dart';

/// A single filter group (e.g. Status, Score, Source).
class FilterGroup {
  const FilterGroup({
    required this.key,
    required this.label,
    required this.options,
    this.allValue = 'all',
  });

  final String key;
  final String label;

  /// value -> label, excluding the "all" entry which is prepended automatically.
  final List<MapEntry<String, String>> options;
  final String allValue;

  List<MapEntry<String, String>> get allOptions => [
    MapEntry(allValue, 'All ${label.toLowerCase()}'),
    ...options,
  ];

  /// Sort groups have no "all" choice: they render as a segmented control.
  bool get isSort => key == 'sort';
}

/// Filter row (mockup "Leads list"): a "Filters" chip that opens one sheet
/// with every group, then quick chips for the first group's values.
///
/// [values] maps group key -> selected option value; missing keys default
/// to the group's "all" value (or the first option for a sort group).
class FilterBar extends StatelessWidget {
  const FilterBar({
    super.key,
    required this.groups,
    required this.values,
    required this.onChanged,
    this.title = 'Filter',
    this.counts,
  });

  final List<FilterGroup> groups;
  final Map<String, String> values;
  final ValueChanged<Map<String, String>> onChanged;

  /// Sheet heading, e.g. "Filter leads".
  final String title;

  /// Optional per-value counts for the first group's quick chips.
  final Map<String, int>? counts;

  FilterGroup get _primary => groups.first;

  String _value(FilterGroup g) =>
      values[g.key] ??
      (g.isSort && g.options.isNotEmpty ? g.options.first.key : g.allValue);

  /// Defaults: "all" for filters, first option for sort.
  Map<String, String> get _defaults => {
    for (final g in groups)
      g.key: g.isSort && g.options.isNotEmpty
          ? g.options.first.key
          : g.allValue,
  };

  /// Filters other than the quick-chip group that differ from default.
  bool get _sheetActive =>
      groups.skip(1).any((g) => _value(g) != _defaults[g.key]);

  Future<void> _openSheet(BuildContext context) async {
    final result = await showAppSheet<Map<String, String>>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _FilterSheet(
        title: title,
        groups: groups,
        initial: {for (final g in groups) g.key: _value(g)},
        defaults: _defaults,
      ),
    );
    if (result != null) onChanged(result);
  }

  @override
  Widget build(BuildContext context) {
    final primary = _primary;
    final current = _value(primary);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: ChipRow(
        children: [
          if (groups.length > 1)
            AppChip(
              label: 'Filters',
              icon: LucideIcons.sliders_horizontal,
              badge: _sheetActive,
              onTap: () => _openSheet(context),
            ),
          for (final o in primary.allOptions)
            AppChip(
              label: o.key == primary.allValue ? 'All' : o.value,
              selected: o.key == current,
              count: counts?[o.key],
              onTap: () {
                if (o.key == current) return;
                onChanged({...values, primary.key: o.key});
              },
            ),
        ],
      ),
    );
  }
}

class _FilterSheet extends StatefulWidget {
  const _FilterSheet({
    required this.title,
    required this.groups,
    required this.initial,
    required this.defaults,
  });

  final String title;
  final List<FilterGroup> groups;
  final Map<String, String> initial;
  final Map<String, String> defaults;

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late final Map<String, String> _draft = {...widget.initial};

  TextStyle _label() => TextStyle(
    fontFamily: 'Satoshi',
    fontSize: 12.5,
    fontWeight: FontWeight.w700,
    color: AppColors.textMuted,
  );

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SheetGrabber(),
            Row(
              children: [
                Expanded(
                  child: Text(
                    widget.title,
                    style: TextStyle(
                      fontFamily: 'Satoshi',
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                      color: AppColors.text,
                    ),
                  ),
                ),
                TextButton(
                  onPressed: () => setState(() {
                    _draft
                      ..clear()
                      ..addAll(widget.defaults);
                  }),
                  child: const Text('Reset'),
                ),
              ],
            ),
            Flexible(
              child: SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final g in widget.groups) ...[
                      Padding(
                        padding: const EdgeInsets.fromLTRB(2, 10, 2, 8),
                        child: Text(g.label, style: _label()),
                      ),
                      if (g.isSort)
                        SegmentedPicker(
                          options: g.options,
                          value: _draft[g.key] ?? widget.defaults[g.key]!,
                          onChanged: (v) => setState(() => _draft[g.key] = v),
                        )
                      else
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            for (final o in g.options)
                              SizedBox(
                                height: 34,
                                child: AppChip(
                                  label: o.value,
                                  selected: _draft[g.key] == o.key,
                                  // Tapping the selected chip clears the group.
                                  onTap: () => setState(() {
                                    _draft[g.key] = _draft[g.key] == o.key
                                        ? g.allValue
                                        : o.key;
                                  }),
                                ),
                              ),
                          ],
                        ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
            AccentButton(
              height: 50,
              onPressed: () => Navigator.pop(context, _draft),
              child: const Text('Show results'),
            ),
          ],
        ),
      ),
    );
  }
}

/// Drag handle at the top of a bottom sheet.
class SheetGrabber extends StatelessWidget {
  const SheetGrabber({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 36,
        height: 4,
        margin: const EdgeInsets.only(bottom: 14),
        decoration: BoxDecoration(
          color: AppColors.border,
          borderRadius: AppRadius.pillAll,
        ),
      ),
    );
  }
}

/// Segmented control (mockup `.seg`): grey track, white selected pill.
class SegmentedPicker extends StatelessWidget {
  const SegmentedPicker({
    super.key,
    required this.options,
    required this.value,
    required this.onChanged,
  });

  final List<MapEntry<String, String>> options;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: AppColors.overlay,
        borderRadius: AppRadius.mdAll,
      ),
      child: Row(
        children: [
          for (final o in options)
            Expanded(
              child: Semantics(
                button: true,
                selected: o.key == value,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () {
                    Haptic.tap();
                    onChanged(o.key);
                  },
                  child: AnimatedContainer(
                    duration: AppMotion.fast,
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: o.key == value ? AppColors.card : null,
                      borderRadius: BorderRadius.circular(9),
                      boxShadow: o.key == value
                          ? const [
                              BoxShadow(
                                color: Color(0x14101828),
                                blurRadius: 2,
                                offset: Offset(0, 1),
                              ),
                            ]
                          : null,
                    ),
                    child: Text(
                      o.value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: 'Satoshi',
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: o.key == value
                            ? AppColors.text
                            : AppColors.textMuted,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
