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
            duration: AppMotion.slow,
            curve: AppMotion.out,
            width: 13,
            height: 13,
            margin: const EdgeInsets.symmetric(horizontal: 8),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: on || error ? color : Colors.transparent,
              border: Border.all(
                color: on || error ? color : AppColors.textMuted,
                width: 1.5,
              ),
            ),
          );
        }),
      ),
    );
  }
}

/// Big 3x4 numeric keypad: digits, a free [corner], backspace.
class PinKeypad extends StatelessWidget {
  const PinKeypad({
    super.key,
    required this.onDigit,
    required this.onBack,
    this.enabled = true,
    this.corner,
  });

  final ValueChanged<String> onDigit;
  final VoidCallback onBack;
  final bool enabled;

  /// Key left of the zero, e.g. the fingerprint button.
  final Widget? corner;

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
    if (label.isEmpty) return SizedBox(height: 66, child: corner);
    final back = label == 'back';
    return Semantics(
      button: true,
      label: back ? 'Delete' : label,
      excludeSemantics: true,
      child: Material(
        type: MaterialType.transparency,
        child: InkResponse(
          radius: 38,
          highlightColor: AppColors.cardRaised,
          splashColor: Colors.transparent,
          onTap: enabled
              ? () {
                  Haptic.tap();
                  back ? onBack() : onDigit(label);
                }
              : null,
          child: SizedBox(
            height: 66,
            child: Center(
              child: back
                  ? Icon(
                      LucideIcons.delete,
                      size: 22,
                      color: AppColors.textMuted,
                    )
                  : Text(
                      label,
                      style: AppText.display(
                        TextStyle(color: AppColors.text, fontSize: 30),
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
