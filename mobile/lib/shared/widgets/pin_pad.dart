import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';

/// Row of PIN dots: filled up to [filled], red when [error].
class PinDots extends StatelessWidget {
  const PinDots({
    super.key,
    required this.filled,
    this.length = 4,
    this.error = false,
  });

  final int filled;
  final int length;
  final bool error;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: '$filled of $length digits entered',
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: List.generate(length, (i) {
          final on = i < filled;
          final color = error ? AppColors.red : AppColors.accent;
          return AnimatedContainer(
            duration: const Duration(milliseconds: 120),
            width: 14,
            height: 14,
            margin: const EdgeInsets.symmetric(horizontal: 7),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: on || error ? color : Colors.transparent,
              border: Border.all(
                color: on || error ? color : AppColors.borderSoft,
                width: 2,
              ),
            ),
          );
        }),
      ),
    );
  }
}

/// Big 3x4 numeric keypad: digits, empty slot, backspace.
class PinKeypad extends StatelessWidget {
  const PinKeypad({
    super.key,
    required this.onDigit,
    required this.onBack,
    this.enabled = true,
  });

  final ValueChanged<String> onDigit;
  final VoidCallback onBack;
  final bool enabled;

  static const _rows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['', '0', 'back'],
  ];

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 320),
      child: Column(
        children: [
          for (final row in _rows)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                children: [
                  for (final label in row)
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        child: _key(label),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _key(String label) {
    if (label.isEmpty) return const SizedBox(height: 56);
    final back = label == 'back';
    return Semantics(
      button: true,
      label: back ? 'Delete' : label,
      excludeSemantics: true,
      child: Material(
        color: back ? Colors.transparent : AppColors.inputFill,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: enabled ? (back ? onBack : () => onDigit(label)) : null,
          child: SizedBox(
            height: 56,
            child: Center(
              child: back
                  ? Icon(
                      LucideIcons.delete,
                      size: 22,
                      color: AppColors.textMuted,
                    )
                  : Text(
                      label,
                      style: TextStyle(
                        color: AppColors.text,
                        fontSize: 24,
                        fontWeight: FontWeight.w500,
                        fontFamily: 'Clash Display',
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
