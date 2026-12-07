import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';
import 'common.dart';
import 'filter_bar.dart' show SheetGrabber;

/// Drag the knob to the end to confirm. A tap or a short drag does nothing, so
/// money actions cannot be triggered by accident. Screen readers can activate
/// it as a normal button.
class SlideToConfirm extends StatefulWidget {
  const SlideToConfirm({
    super.key,
    required this.label,
    required this.onConfirmed,
  });

  final String label;
  final VoidCallback onConfirmed;

  @override
  State<SlideToConfirm> createState() => _SlideToConfirmState();
}

class _SlideToConfirmState extends State<SlideToConfirm> {
  static const _height = 60.0;
  static const _knob = 52.0;

  double _at = 0; // 0..1 along the track
  bool _dragging = false;
  bool _done = false;

  void _confirm() {
    if (_done) return;
    setState(() {
      _done = true;
      _dragging = false;
      _at = 1;
    });
    Haptic.tap();
    widget.onConfirmed();
  }

  @override
  Widget build(BuildContext context) {
    final still = _dragging || AppMotion.reduce(context);
    final duration = still ? Duration.zero : AppMotion.springDuration;
    return Semantics(
      button: true,
      label: widget.label,
      onTap: _confirm,
      excludeSemantics: true,
      child: LayoutBuilder(
        builder: (context, box) {
          final travel = box.maxWidth - _knob - 8;
          return Container(
            height: _height,
            decoration: BoxDecoration(
              color: AppColors.card,
              borderRadius: AppRadius.pillAll,
              border: Border.all(color: AppColors.borderSoft),
            ),
            child: Stack(
              children: [
                // Filled trail behind the knob.
                AnimatedPositioned(
                  duration: duration,
                  curve: AppMotion.spring,
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: _knob + 8 + travel * _at,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: AppColors.accent.withValues(alpha: 0.18),
                      borderRadius: AppRadius.pillAll,
                    ),
                  ),
                ),
                Center(
                  child: Opacity(
                    opacity: (1 - _at * 1.6).clamp(0.0, 1.0),
                    child: Text(
                      widget.label,
                      style: TextStyle(
                        fontFamily: 'Satoshi',
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ),
                ),
                AnimatedPositioned(
                  duration: duration,
                  curve: AppMotion.spring,
                  left: 3 + travel * _at,
                  top: (_height - _knob) / 2 - 1,
                  child: GestureDetector(
                    key: const Key('slide-knob'),
                    onHorizontalDragStart: (_) {
                      if (!_done) setState(() => _dragging = true);
                    },
                    onHorizontalDragUpdate: (d) {
                      if (_done) return;
                      setState(() {
                        _at = (_at + d.delta.dx / travel).clamp(0.0, 1.0);
                      });
                    },
                    onHorizontalDragEnd: (_) {
                      if (_done) return;
                      if (_at > 0.85) return _confirm();
                      setState(() {
                        _dragging = false;
                        _at = 0;
                      });
                    },
                    child: Container(
                      width: _knob,
                      height: _knob,
                      decoration: BoxDecoration(
                        color: AppColors.accent,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        _done ? LucideIcons.check : LucideIcons.chevrons_right,
                        color: AppColors.onAccent,
                        size: 22,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Bottom sheet that resolves true only after the slider is completed.
Future<bool> showSlideConfirm(
  BuildContext context, {
  required String title,
  required String message,
  required String label,
}) async {
  final ok = await showAppSheet<bool>(
    context: context,
    builder: (sheet) => SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Center(child: SheetGrabber()),
            const SizedBox(height: 14),
            Text(
              title,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            Text(message, style: TextStyle(color: AppColors.textMuted)),
            const SizedBox(height: 20),
            SlideToConfirm(
              label: label,
              onConfirmed: () {
                // Let the knob land before the sheet closes.
                Future<void>.delayed(const Duration(milliseconds: 280), () {
                  if (sheet.mounted) Navigator.of(sheet).pop(true);
                });
              },
            ),
          ],
        ),
      ),
    ),
  );
  return ok ?? false;
}
