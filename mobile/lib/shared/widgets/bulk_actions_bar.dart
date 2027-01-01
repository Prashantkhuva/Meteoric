import 'package:flutter/material.dart';

import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';
import 'common.dart';
import 'filter_bar.dart' show SheetGrabber;

/// Fixed bottom bar shown while rows are selected — mirrors the web
/// admin's BulkActionBar: "N selected · Clear" + optional Delete and
/// Status buttons.
class BulkActionBar extends StatelessWidget {
  const BulkActionBar({
    super.key,
    required this.count,
    required this.onClear,
    this.onDelete,
    this.statusOptions,
    this.onStatus,
    this.busy = false,
    this.allSelected = false,
    this.onToggleAll,
  });

  final int count;
  final VoidCallback onClear;
  final bool allSelected;
  final VoidCallback? onToggleAll;
  final VoidCallback? onDelete;

  /// When set, shows a status picker button with these options.
  final List<MapEntry<String, String>>? statusOptions;
  final ValueChanged<String>? onStatus;
  final bool busy;

  Future<void> _pickStatus(BuildContext context) async {
    final options = statusOptions!;
    final selected = await showAppSheet<String>(
      context: context,
      builder: (sheetContext) => SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(8, 8, 8, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SheetGrabber(),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                child: Text(
                  'Move $count to…',
                  style: AppText.display(
                    TextStyle(color: AppColors.text, fontSize: 26),
                  ),
                ),
              ),
              for (final opt in options)
                ListTile(
                  shape: RoundedRectangleBorder(borderRadius: AppRadius.mdAll),
                  title: Text(
                    opt.value,
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 15,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                  onTap: () => Navigator.pop(sheetContext, opt.key),
                ),
            ],
          ),
        ),
      ),
    );
    if (selected != null) onStatus!(selected);
  }

  @override
  Widget build(BuildContext context) {
    // Floating dark bar above the list (mockup `.sel-bar`).
    return SafeArea(
      top: false,
      minimum: const EdgeInsets.only(bottom: 12),
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 16),
        padding: const EdgeInsets.fromLTRB(6, 6, 8, 6),
        decoration: BoxDecoration(
          color: AppColors.accent,
          borderRadius: AppRadius.pillAll,
        ),
        child: Row(
          children: [
            _BarIcon(
              icon: LucideIcons.x,
              tooltip: 'Clear selection',
              onPressed: busy ? null : onClear,
            ),
            Expanded(
              child: Text(
                '$count selected',
                style: TextStyle(
                  color: AppColors.onAccent,
                  fontSize: 15,
                  fontWeight: FontWeight.w500,
                  fontFamily: 'Bricolage',
                ),
              ),
            ),
            if (busy)
              const Padding(
                padding: EdgeInsets.all(12),
                child: AppSpinner(color: AppPalette.ink),
              ),
            if (onToggleAll != null && !busy)
              _BarIcon(
                icon: allSelected
                    ? LucideIcons.square_minus
                    : LucideIcons.list_checks,
                tooltip: allSelected ? 'Clear all' : 'Select all',
                onPressed: onToggleAll,
              ),
            if (statusOptions != null && onStatus != null)
              _BarIcon(
                icon: LucideIcons.arrow_right_left,
                tooltip: 'Change status',
                onPressed: busy || count == 0
                    ? null
                    : () => _pickStatus(context),
              ),
            if (onDelete != null)
              _BarIcon(
                icon: LucideIcons.trash,
                tooltip: 'Delete selected',
                color: const Color(0xFFC2321F),
                onPressed: busy || count == 0 ? null : onDelete,
              ),
          ],
        ),
      ),
    );
  }
}

class _BarIcon extends StatelessWidget {
  const _BarIcon({
    required this.icon,
    required this.tooltip,
    this.onPressed,
    this.color = AppPalette.ink,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: tooltip,
      onPressed: onPressed == null
          ? null
          : () {
              Haptic.tap();
              onPressed!();
            },
      icon: Icon(
        icon,
        size: 20,
        color: onPressed == null ? color.withValues(alpha: 0.4) : color,
      ),
    );
  }
}

/// Confirmation dialog used by every bulk delete.
Future<bool> confirmBulkDelete(
  BuildContext context, {
  required int count,
  String label = 'items',
}) => showConfirmDialog(
  context,
  title: 'Delete $count $label?',
  message:
      'This permanently deletes the selected $label. This cannot be undone.',
  confirmLabel: 'Delete',
  destructive: true,
);
