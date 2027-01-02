import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../shared/widgets/rolling_number.dart';

/// Half-circle of collected, due and late money around the collected total.
/// It sweeps open on entrance, and glides to new values after that.
class MoneyArc extends StatefulWidget {
  const MoneyArc({
    super.key,
    required this.paid,
    required this.due,
    required this.late,
    required this.format,
    required this.label,
    required this.note,
    required this.good,
  });

  final double paid;
  final double due;
  final double late;
  final String Function(num value) format;
  final String label;
  final String note;
  final bool good;

  @override
  State<MoneyArc> createState() => _MoneyArcState();
}

/// Start and length of a segment, as shares of the half circle.
typedef _Seg = (double, double);

class _MoneyArcState extends State<MoneyArc>
    with SingleTickerProviderStateMixin {
  // 1.3 s per segment, each starting 0.16 s after the one before.
  static const _ms = 1620;
  late final _run = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: _ms),
  );
  List<_Seg> _from = const [];
  int? _epoch;

  List<_Seg> get _target {
    final parts = [widget.paid, widget.due, widget.late];
    final total = parts.fold<double>(0, (a, b) => a + b);
    var at = 0.0;
    return [
      for (final p in parts)
        () {
          final share = total > 0 ? p / total : 0.0;
          final seg = (at, share);
          at += share;
          return seg;
        }(),
    ];
  }

  double _part(int fromMs, int lengthMs) => AppMotion.out.transform(
    ((_run.value * _ms - fromMs) / lengthMs).clamp(0, 1).toDouble(),
  );

  List<_Seg> _now(List<_Seg> to) => [
    for (var i = 0; i < to.length; i++)
      () {
        final t = _part(i * 160, 1300);
        final f = _from[i];
        return (f.$1 + (to[i].$1 - f.$1) * t, f.$2 + (to[i].$2 - f.$2) * t);
      }(),
  ];

  void _play() {
    if (AppMotion.reduce(context)) {
      _run.value = 1;
    } else {
      _run.forward(from: 0);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final epoch = MotionEpoch.of(context);
    if (epoch == _epoch) return;
    _epoch = epoch;
    _from = [for (final s in _target) (s.$1, 0)];
    _play();
  }

  @override
  void didUpdateWidget(MoneyArc old) {
    super.didUpdateWidget(old);
    if (old.paid == widget.paid &&
        old.due == widget.due &&
        old.late == widget.late) {
      return;
    }
    // Carry on from what is on screen, even in the middle of a sweep.
    final parts = [old.paid, old.due, old.late];
    final total = parts.fold<double>(0, (a, b) => a + b);
    var at = 0.0;
    final was = <_Seg>[];
    for (final p in parts) {
      final share = total > 0 ? p / total : 0.0;
      was.add((at, share));
      at += share;
    }
    _from = _now(was);
    _play();
  }

  @override
  void dispose() {
    _run.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final target = _target;
    return Semantics(
      label:
          '${widget.format(widget.paid)} ${widget.label}, '
          '${widget.format(widget.due)} due, '
          '${widget.format(widget.late)} late. ${widget.note}',
      excludeSemantics: true,
      child: AspectRatio(
        aspectRatio: 350 / 190,
        child: AnimatedBuilder(
          animation: _run,
          builder: (context, child) =>
              CustomPaint(painter: _ArcPainter(_now(target)), child: child),
          child: Align(
            alignment: Alignment.bottomCenter,
            child: FractionallySizedBox(
              widthFactor: 0.74,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: MediaQuery.withNoTextScaling(
                      child: RollingNumber(
                        widget.format(widget.paid.round()),
                        // Another period: turn even when the amount is the same.
                        spin: widget.label,
                        style: AppText.display(
                          TextStyle(
                            color: AppColors.text,
                            fontSize: 50,
                            height: 1,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: AnimatedSwitcher(
                      duration: AppMotion.reduce(context)
                          ? Duration.zero
                          : const Duration(milliseconds: 500),
                      switchInCurve: AppMotion.out,
                      switchOutCurve: const Interval(.6, 1),
                      transitionBuilder: (child, t) => FadeTransition(
                        opacity: t,
                        child: SlideTransition(
                          position: Tween(
                            begin: const Offset(0, .5),
                            end: Offset.zero,
                          ).animate(t),
                          child: child,
                        ),
                      ),
                      child: Text(
                        widget.label,
                        key: ValueKey(widget.label),
                        maxLines: 1,
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 16,
                          height: 1.25,
                        ),
                      ),
                    ),
                  ),
                  // Held open when empty, so the number never jumps.
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      widget.note,
                      maxLines: 1,
                      style: TextStyle(
                        color: widget.good
                            ? AppColors.emerald
                            : AppColors.textMuted,
                        fontSize: 13.5,
                        height: 1.45,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ArcPainter extends CustomPainter {
  const _ArcPainter(this.segments);

  final List<_Seg> segments;

  static const _due = Color(0xFF5F5F5B);

  @override
  void paint(Canvas canvas, Size size) {
    final stroke = size.width * 17 / 350;
    final radius = (size.width - stroke) / 2;
    final rect = Rect.fromCircle(
      center: Offset(size.width / 2, radius + stroke / 2),
      radius: radius,
    );
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke;
    // Nothing billed yet: an empty track, not an empty space.
    if (segments.every((s) => s.$2 == 0)) {
      canvas.drawArc(
        rect,
        math.pi,
        math.pi,
        false,
        paint..color = AppColors.overlay,
      );
      return;
    }
    final colors = [AppColors.accent, _due, AppColors.red];
    for (final (i, s) in segments.indexed) {
      // A small gap between neighbours; the last one runs to the end.
      final end = s.$1 + s.$2 > 0.999 ? 0.0 : 0.009;
      final sweep = s.$2 - end;
      if (sweep <= 0) continue;
      canvas.drawArc(
        rect,
        math.pi * (1 + s.$1),
        math.pi * sweep,
        false,
        paint..color = colors[i],
      );
    }
  }

  @override
  bool shouldRepaint(_ArcPainter old) => old.segments != segments;
}

/// Open leads per stage as domes on a line, taller with more leads.
class PipelineDomes extends StatelessWidget {
  const PipelineDomes({super.key, required this.stages});

  final List<(String, int, VoidCallback)> stages;

  @override
  Widget build(BuildContext context) {
    final most = stages.fold(0, (m, s) => math.max(m, s.$2));
    // 19 px per lead while that fits, then to scale.
    final unit = most == 0 ? 0.0 : math.min(19.0, 114 / most);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        for (final (i, s) in stages.indexed) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(
            child: Semantics(
              button: true,
              label: '${s.$1}, ${s.$2} leads',
              excludeSemantics: true,
              child: Pressable(
                onPressed: s.$3,
                child: Column(
                  children: [
                    TweenAnimationBuilder<double>(
                      key: ValueKey(MotionEpoch.of(context)),
                      tween: Tween(
                        begin: AppMotion.reduce(context) ? null : 0,
                        end: 42 + s.$2 * unit,
                      ),
                      duration: const Duration(milliseconds: 800),
                      curve: AppMotion.out,
                      builder: (_, h, _) => Container(
                        height: h,
                        alignment: Alignment.bottomCenter,
                        padding: const EdgeInsets.only(bottom: 9),
                        decoration: BoxDecoration(
                          color: i == 0 ? AppColors.accent : AppColors.overlay,
                          borderRadius: const BorderRadius.vertical(
                            top: Radius.elliptical(60, 48),
                          ),
                        ),
                        child: OverflowBox(
                          alignment: Alignment.bottomCenter,
                          maxHeight: 40,
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(
                              '${s.$2}',
                              textScaler: TextScaler.noScaling,
                              style: AppText.display(
                                TextStyle(
                                  color: i == 0
                                      ? AppColors.onAccent
                                      : AppColors.text,
                                  fontSize: 24,
                                  height: 1.1,
                                ),
                              ).copyWith(fontWeight: FontWeight.w300),
                            ),
                          ),
                        ),
                      ),
                    ),
                    Container(height: 1, color: const Color(0x3AFFFFFF)),
                    const SizedBox(height: 8),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        s.$1,
                        maxLines: 1,
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}
