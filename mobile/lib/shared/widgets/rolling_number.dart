import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';

import '../../core/theme.dart';

/// Odometer text. When [text] changes, each digit column rolls on its own
/// spring to its new value. Higher columns start 45ms later each, so a carry
/// ripples left. Digits sit on a shallow drum (squash + fade toward the edges)
/// and stretch slightly with their own speed. Leading columns grow in and fold
/// away. Non-digits (₹, commas, L, %) stay in place.
///
/// On first build (a page opening) every column rolls up from 0 (a plain 0
/// makes one full turn), and again whenever [MotionEpoch] changes (a home tab
/// shown again). Reduced motion:
/// plain text.
class RollingNumber extends StatefulWidget {
  const RollingNumber(this.text, {super.key, required this.style, this.spin});

  final String text;
  final TextStyle style;

  /// When this changes, every digit turns once more, even if [text] is the same.
  final Object? spin;

  @override
  State<RollingNumber> createState() => _RollingNumberState();
}

/// Text split around its digits: "₹2,48,500" → prefix "₹", digits "248500",
/// separators {3: ",", 5: ","} keyed by how many digits sit to their right.
class _Parts {
  _Parts(String text) {
    final first = text.indexOf(RegExp(r'\d'));
    if (first < 0) {
      prefix = text;
      suffix = '';
      digits = '';
      return;
    }
    final last = text.lastIndexOf(RegExp(r'\d'));
    prefix = text.substring(0, first);
    suffix = text.substring(last + 1);
    final body = text.substring(first, last + 1).split('');
    digits = body.where(_isDigit).join();
    var right = digits.length;
    for (final ch in body) {
      if (_isDigit(ch)) {
        right--;
      } else {
        seps[right] = (seps[right] ?? '') + ch;
      }
    }
  }

  late final String prefix;
  late final String suffix;
  late final String digits;
  final Map<int, String> seps = {};

  /// Value column [c] (0 = rightmost) rolls to: every digit from the left up
  /// to and including that column, so carries spin the lower columns through.
  int target(int c) =>
      c < digits.length ? int.parse(digits.substring(0, digits.length - c)) : 0;

  static bool _isDigit(String c) =>
      c.codeUnitAt(0) >= 48 && c.codeUnitAt(0) <= 57;
}

class _RollingNumberState extends State<RollingNumber> {
  late _Parts _parts = _Parts(widget.text);

  /// Columns ever shown. Ones no longer needed fold to zero width.
  late int _cols = _parts.digits.length;

  /// Every separator ever shown, so a dropped one can fold away too.
  late final Map<int, String> _sepChars = {..._parts.seps};
  bool _built = false;

  @override
  void didUpdateWidget(RollingNumber old) {
    super.didUpdateWidget(old);
    if (old.text == widget.text) return;
    _parts = _Parts(widget.text);
    _cols = math.max(_cols, _parts.digits.length);
    _sepChars.addAll(_parts.seps);
  }

  @override
  Widget build(BuildContext context) {
    final style = AppText.tabular(widget.style);
    if (AppMotion.reduce(context) || _parts.digits.isEmpty) {
      return Text(widget.text, style: style, maxLines: 1);
    }
    final appear = _built;
    _built = true;
    final epoch = MotionEpoch.of(context);
    return Semantics(
      label: widget.text,
      excludeSemantics: true,
      // Baseline, not centre: the ₹ comes from a fallback font with a taller line box, and centring
      // that against the digit columns left it riding above them.
      child: Row(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.baseline,
        textBaseline: TextBaseline.alphabetic,
        children: [
          if (_parts.prefix.isNotEmpty) Text(_parts.prefix, style: style),
          for (var c = _cols - 1; c >= 0; c--) ...[
            _DigitColumn(
              key: ValueKey('c$c'),
              column: c,
              target: _parts.target(c),
              visible: c == 0 || c < _parts.digits.length,
              appear: appear,
              epoch: epoch,
              spin: widget.spin,
              style: style,
            ),
            if (_sepChars[c] != null)
              _Fold(
                key: ValueKey('s$c'),
                visible: _parts.seps.containsKey(c),
                child: Text(_parts.seps[c] ?? _sepChars[c]!, style: style),
              ),
          ],
          if (_parts.suffix.isNotEmpty) Text(_parts.suffix, style: style),
        ],
      ),
    );
  }
}

/// Settles on a value with one small overshoot (stiffness 280, damping 22).
const _roll = SpringDescription(mass: 1, stiffness: 280, damping: 22);

/// Columns growing in and folding away (stiffness 380, damping 22).
const _grow = SpringDescription(mass: 1, stiffness: 380, damping: 22);

/// One digit column on a drum. [target] counts every digit up to this column,
/// so 248 → 251 turns the tens column 24 → 25 while the ones spin through.
class _DigitColumn extends StatefulWidget {
  const _DigitColumn({
    super.key,
    required this.column,
    required this.target,
    required this.visible,
    required this.appear,
    required this.epoch,
    required this.spin,
    required this.style,
  });

  final int column;
  final int target;
  final bool visible;

  /// Created after the first build: roll up from blank and grow in.
  final bool appear;

  /// A change rolls the column up from 0 again.
  final int epoch;

  /// A change adds one turn.
  final Object? spin;
  final TextStyle style;

  @override
  State<_DigitColumn> createState() => _DigitColumnState();
}

class _DigitColumnState extends State<_DigitColumn>
    with TickerProviderStateMixin {
  late final AnimationController _pos = AnimationController.unbounded(
    vsync: this,
    value: _origin,
  );
  late final AnimationController _width = AnimationController.unbounded(
    vsync: this,
    value: widget.appear || !widget.visible ? 0 : 1,
  );
  Timer? _delay;

  /// Where the column rolls up from. A lone 0 has no distance to cover, so it starts a turn back.
  double get _origin => widget.column == 0 && widget.target == 0 ? -10 : 0;

  // Glyph metrics for this style: line height and the width of each digit.
  TextStyle? _measured;
  TextScaler? _scaler;
  double _h = 0;
  final List<double> _w = List.filled(10, 0);

  @override
  void initState() {
    super.initState();
    _start();
    if (widget.appear) _fold();
  }

  @override
  void didUpdateWidget(_DigitColumn old) {
    super.didUpdateWidget(old);
    if (old.epoch != widget.epoch) {
      _delay?.cancel();
      _delay = null;
      _pos.value = _origin;
      _start();
    } else if (old.target != widget.target || old.spin != widget.spin) {
      // Same digit at both ends, so the extra turn starts without a jump.
      if (old.spin != widget.spin && widget.visible) _pos.value -= 10;
      _start();
    }
    if (old.visible != widget.visible) _fold();
  }

  /// Higher columns wait 45ms per column so the carry ripples left.
  void _start() {
    if (_delay != null) return; // already queued: it reads the latest target
    if (widget.column == 0) return _rollTo();
    _delay = Timer(Duration(milliseconds: 45 * widget.column), () {
      _delay = null;
      if (mounted) _rollTo();
    });
  }

  void _rollTo() {
    final t = widget.target.toDouble();
    final v = _pos.velocity;
    var x = _pos.value;
    // A big jump spins two turns at most: drop whole turns, same digit shows.
    final d = t - x;
    if (d.abs() > 25) x += ((d - d.sign * 15) / 10).truncate() * 10;
    _pos.value = x;
    _pos.animateWith(SpringSimulation(_roll, x, t, v));
  }

  void _fold() => _width.animateWith(
    SpringSimulation(
      _grow,
      _width.value,
      widget.visible ? 1 : 0,
      _width.velocity,
    ),
  );

  void _measure(TextStyle style, TextScaler scaler) {
    if (_measured == style && _scaler == scaler) return;
    _measured = style;
    _scaler = scaler;
    for (var d = 0; d < 10; d++) {
      final tp = TextPainter(
        text: TextSpan(text: '$d', style: style),
        textDirection: TextDirection.ltr,
        textScaler: scaler,
      )..layout();
      _w[d] = tp.width;
      _h = tp.height;
      tp.dispose();
    }
  }

  @override
  void dispose() {
    _delay?.cancel();
    _pos.dispose();
    _width.dispose();
    super.dispose();
  }

  /// A column folding away goes blank. One in use rolls up from 0, so the commas never stand alone.
  bool _blank(int i) => !widget.visible && i <= 0;

  static int _digit(int i) => (i % 10 + 10) % 10;

  @override
  Widget build(BuildContext context) {
    _measure(widget.style, MediaQuery.textScalerOf(context));
    final h = _h, r = h * 0.9;
    final baseColor =
        widget.style.color ?? DefaultTextStyle.of(context).style.color;
    return AnimatedBuilder(
      animation: Listenable.merge([_pos, _width]),
      builder: (context, _) {
        final x = _pos.value;
        final base = x.floor();
        double glyphW(int i) => _blank(i) ? _w[0] : _w[_digit(i)];
        // Natural width when still (no gap round a thin "1"), blended in motion.
        final natural =
            glyphW(base) + (glyphW(base + 1) - glyphW(base)) * (x - base);
        final w = math.max(0.0, _width.value);
        final wc = math.min(w, 1.0);
        final speed = _pos.velocity.abs() * h; // px per second
        final stretch = 1 + math.min(speed * 0.00002, 0.06).toDouble();

        final Widget column = SizedBox(
          width: natural * w,
          height: h,
          child: Stack(
            clipBehavior: Clip.hardEdge,
            children: [
              for (var k = 0; k < 4; k++)
                if (!_blank(base - 1 + k))
                  _glyph(base - 1 + k, x, h, r, baseColor),
            ],
          ),
        );
        return Opacity(
          opacity: (w * 1.5 - 0.2).clamp(0.0, 1.0),
          child: Transform(
            alignment: Alignment.center,
            transform: Matrix4.diagonal3Values(0.45 + 0.55 * wc, stretch, 1),
            child: column,
          ),
        );
      },
    );
  }

  /// Digit [i] on the drum: away from the window it squashes and fades.
  Widget _glyph(int i, double x, double h, double r, Color? color) {
    final a = ((i - x) * h / r).clamp(-1.5, 1.5);
    final cs = math.cos(a);
    return Positioned(
      left: -h,
      right: -h,
      top: 0,
      child: Transform(
        alignment: Alignment.center,
        transform: Matrix4.translationValues(0, r * math.sin(a), 0)
          ..scaleByDouble(1, cs, 1, 1),
        child: Text(
          '${_digit(i)}',
          textAlign: TextAlign.center,
          maxLines: 1,
          style: widget.style.copyWith(
            color: color?.withValues(
              alpha: (color.a * cs * cs * cs).clamp(0.0, 1.0),
            ),
          ),
        ),
      ),
    );
  }
}

/// Width + fade fold for a separator beside a folding column.
class _Fold extends StatefulWidget {
  const _Fold({super.key, required this.visible, required this.child});

  final bool visible;
  final Widget child;

  @override
  State<_Fold> createState() => _FoldState();
}

class _FoldState extends State<_Fold> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController.unbounded(
    vsync: this,
    value: widget.visible ? 1 : 0,
  );

  @override
  void didUpdateWidget(_Fold old) {
    super.didUpdateWidget(old);
    if (old.visible != widget.visible) {
      _c.animateWith(
        SpringSimulation(_grow, _c.value, widget.visible ? 1 : 0, _c.velocity),
      );
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _c,
    builder: (_, child) {
      final w = _c.value.clamp(0.0, 1.0);
      return ClipRect(
        child: Align(
          alignment: Alignment.centerLeft,
          widthFactor: w,
          child: Opacity(
            opacity: (w * 1.5 - 0.2).clamp(0.0, 1.0),
            child: child,
          ),
        ),
      );
    },
    child: widget.child,
  );
}
