import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme.dart';
import 'brand_logo.dart';

/// Logo opening, once per app start. It continues the native start screen:
/// the mark makes room for the name, then the curved sheet lifts off the app.
class AppIntro extends StatefulWidget {
  const AppIntro({super.key, required this.child});

  final Widget child;

  /// True until the sheet starts to lift. Prompts and entrances wait for it.
  static ValueListenable<bool> get covering => _covering;
  static final _covering = ValueNotifier(false);

  /// Runs [action] when the sheet starts to lift, or now if there is no intro.
  static void whenLifted(VoidCallback action) {
    if (!_covering.value) return action();
    late final VoidCallback listener;
    listener = () {
      _covering.removeListener(listener);
      action();
    };
    _covering.addListener(listener);
  }

  @override
  State<AppIntro> createState() => _AppIntroState();
}

class _AppIntroState extends State<AppIntro>
    with SingleTickerProviderStateMixin {
  static const _liftAt = 0.6;

  static const _lightIcons = SystemUiOverlayStyle(
    statusBarIconBrightness: Brightness.light,
    statusBarBrightness: Brightness.dark,
  );

  late final AnimationController _ctl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1900),
    // Reduced motion still plays, as a plain fade. See [_IntroPainter].
    animationBehavior: AnimationBehavior.preserve,
  );
  bool _done = false;

  @override
  void initState() {
    super.initState();
    AppIntro._covering.value = true;
    _ctl.addListener(() {
      if (_ctl.value >= _liftAt) AppIntro._covering.value = false;
    });
    _ctl.addStatusListener((status) {
      if (status.isCompleted) setState(() => _done = true);
    });
    // The first frame builds and draws the whole app. Start the clock when it is
    // on screen, or a slow phone skips the animation. The timeout makes sure
    // the app never stays covered.
    WidgetsBinding.instance.waitUntilFirstFrameRasterized
        .timeout(const Duration(seconds: 3), onTimeout: () {})
        .then((_) {
          if (mounted) _ctl.forward();
        });
  }

  @override
  void dispose() {
    AppIntro._covering.value = false;
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      textDirection: TextDirection.ltr,
      children: [
        Positioned.fill(
          // Screens without an app bar set no icon colour of their own.
          child: AnnotatedRegion<SystemUiOverlayStyle>(
            value: _lightIcons,
            child: RepaintBoundary(child: widget.child),
          ),
        ),
        if (!_done)
          Positioned.fill(
            child: ValueListenableBuilder(
              valueListenable: AppIntro.covering,
              builder: (context, covering, child) =>
                  IgnorePointer(ignoring: !covering, child: child),
              child: AbsorbPointer(
                child: AnnotatedRegion<SystemUiOverlayStyle>(
                  value: _lightIcons,
                  child: RepaintBoundary(
                    child: CustomPaint(
                      key: const ValueKey('app-intro'),
                      painter: _IntroPainter(_ctl, AppMotion.reduce(context)),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _IntroPainter extends CustomPainter {
  _IntroPainter(this.t, this.reduce) : super(repaint: t);

  final Animation<double> t;
  final bool reduce;

  /// Width of the mark's box on the first frame, in dp. Must match
  /// android/app/src/main/res/drawable/splash_mark.xml.
  static const markStart = 96.0;
  static const logoWidth = 224.0;

  static const _inOut = Cubic(0.7, 0, 0.2, 1);

  /// The sheet starts as the native start screen's black and warms to a grey
  /// that stands out from the app's own black when it lifts.
  static const _sheet = Color(0xFF242424);

  double _at(double from, double to, Curve curve) =>
      Interval(from, to, curve: curve).transform(t.value);

  @override
  void paint(Canvas canvas, Size size) {
    final lift = _at(_AppIntroState._liftAt, 1, _inOut);
    if (reduce) {
      final alpha = 1 - lift;
      canvas.drawRect(
        Offset.zero & size,
        Paint()..color = brandInk.withValues(alpha: alpha),
      );
      _mark(canvas, size, 0, alpha);
      return;
    }

    // Sheet: curved at both ends, taller than the screen.
    final w = size.width, h = size.height;
    canvas.save();
    canvas.translate(0, -0.25 * h - lift * 1.5 * h);
    canvas.drawPath(
      Path()
        ..moveTo(0, 0.25 * h)
        ..quadraticBezierTo(w / 2, -0.1 * h, w, 0.25 * h)
        ..lineTo(w, 1.5 * h)
        ..quadraticBezierTo(w / 2, 1.15 * h, 0, 1.5 * h)
        ..close(),
      Paint()..color = Color.lerp(brandInk, _sheet, _at(0.1, 0.5, _inOut))!,
    );
    canvas.restore();

    final leave = _at(0.57, 0.77, Curves.easeInCubic);
    if (leave == 1) return;
    canvas.translate(0, -60 * leave);
    _mark(canvas, size, _at(0.07, 0.32, _inOut), 1 - leave);

    final scale = logoWidth / 1113;
    canvas.save();
    canvas.translate((w - logoWidth) / 2, h / 2 - 128 * scale);
    canvas.scale(scale);
    canvas.clipRect(const Rect.fromLTRB(290, 36, 1113, 206));
    final paint = Paint()..color = Colors.white.withValues(alpha: 1 - leave);
    for (var i = 0; i < logoLetters.length; i++) {
      final start = 0.2 + i * 0.014;
      final rise = _at(start, start + 0.24, AppMotion.out);
      canvas.drawPath(logoLetters[i].shift(Offset(0, 176 * (1 - rise))), paint);
    }
    canvas.restore();
  }

  /// The mark, from the middle of the screen (0) to its place in the logo (1).
  void _mark(Canvas canvas, Size size, double place, double alpha) {
    const end = logoWidth / 1113;
    final scale = markStart / 256 + (end - markStart / 256) * place;
    final x = size.width / 2 + (128 * end - logoWidth / 2) * place;
    final paint = Paint()..color = Colors.white.withValues(alpha: alpha);
    canvas.save();
    canvas.translate(x, size.height / 2);
    canvas.scale(scale);
    canvas.translate(-128, -128);
    canvas.drawPath(crestTop, paint);
    canvas.drawPath(crestBand, paint);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_IntroPainter old) => old.reduce != reduce;
}
