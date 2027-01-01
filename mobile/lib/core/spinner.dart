import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'theme.dart';

/// The app's one loading mark: a round-capped arc that fades along its tail.
/// Use it inside buttons and small spots; lists and pages use skeletons.
class AppSpinner extends StatefulWidget {
  const AppSpinner({super.key, this.size = 18, this.color, this.label});

  final double size;
  final Color? color;

  /// Read out by screen readers; "Loading" when null.
  final String? label;

  @override
  State<AppSpinner> createState() => _AppSpinnerState();
}

class _AppSpinnerState extends State<AppSpinner>
    with SingleTickerProviderStateMixin {
  late final AnimationController _turn = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  )..repeat();

  @override
  void dispose() {
    _turn.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: widget.label ?? 'Loading',
    child: RepaintBoundary(
      child: RotationTransition(
        turns: _turn,
        child: CustomPaint(
          size: Size.square(widget.size),
          painter: _ArcPainter(
            widget.color ??
                DefaultTextStyle.of(context).style.color ??
                AppColors.text,
          ),
        ),
      ),
    ),
  );
}

class _ArcPainter extends CustomPainter {
  const _ArcPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final stroke = math.max(1.8, size.width * 0.11);
    final rect = (Offset.zero & size).deflate(stroke / 2);
    const sweep = math.pi * 1.5;
    canvas.drawArc(
      rect,
      0,
      sweep,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..shader = SweepGradient(
          endAngle: sweep,
          colors: [color.withValues(alpha: 0), color],
        ).createShader(rect),
    );
    // Only the leading end is round; a round tail would show as a dot.
    final end =
        rect.center +
        Offset(math.cos(sweep), math.sin(sweep)) * (rect.width / 2);
    canvas.drawCircle(end, stroke / 2, Paint()..color = color);
  }

  @override
  bool shouldRepaint(_ArcPainter old) => old.color != color;
}

/// Fades between [child] and a spinner without changing size, so a button
/// never jumps when work starts.
class BusySwap extends StatelessWidget {
  const BusySwap({super.key, required this.busy, required this.child});

  final bool busy;
  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    alignment: Alignment.center,
    children: [
      AnimatedOpacity(
        opacity: busy ? 0 : 1,
        duration: AppMotion.base,
        child: AnimatedScale(
          scale: busy ? 0.9 : 1,
          duration: AppMotion.slow,
          curve: AppMotion.out,
          child: child,
        ),
      ),
      AnimatedSwitcher(
        duration: AppMotion.slow,
        transitionBuilder: (child, a) => FadeTransition(
          opacity: a,
          child: ScaleTransition(
            scale: a.drive(Tween(begin: 0.6, end: 1)),
            child: child,
          ),
        ),
        child: busy ? const AppSpinner(size: 20) : const SizedBox.shrink(),
      ),
    ],
  );
}
