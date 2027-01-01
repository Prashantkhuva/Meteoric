import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'spinner.dart';

export 'spinner.dart';

/// App colours. Screens read them through [AppColors].
class AppPalette {
  const AppPalette({
    required this.background,
    required this.card,
    required this.cardRaised,
    required this.overlay,
    required this.border,
    required this.borderSoft,
    required this.borderFaint,
    required this.highlight,
    required this.text,
    required this.textMuted,
    required this.textFaint,
    required this.accent,
    required this.accentSoft,
    required this.tint,
    required this.emerald,
    required this.amber,
    required this.red,
    required this.sky,
    required this.violet,
    required this.onAccent,
    required this.inputFill,
    required this.inputFillDark,
    required this.pressedFill,
    required this.overlayScrim,
    required this.shimmerBase,
    required this.shimmerHighlight,
    required this.successTint,
    required this.errorTint,
    required this.infoTint,
  });

  final Color background;
  final Color card;
  final Color cardRaised;
  final Color overlay;
  final Color border;
  final Color borderSoft;
  final Color borderFaint;
  final Color highlight;
  final Color text;
  final Color textMuted;
  final Color textFaint;
  final Color accent;
  final Color accentSoft;
  final Color tint;
  final Color emerald;
  final Color amber;
  final Color red;
  final Color sky;
  final Color violet;
  final Color onAccent;
  final Color inputFill;
  final Color inputFillDark;
  final Color pressedFill;
  final Color overlayScrim;
  final Color shimmerBase;
  final Color shimmerHighlight;
  final Color successTint;
  final Color errorTint;
  final Color infoTint;

  /// The one palette: near-black ground, white for what matters, colour only
  /// for status (paid, waiting, late) and for clients ([ClientColor]).
  static const AppPalette dark = AppPalette(
    background: Color(0xFF0C0C0C),
    card: Color(0xFF171717),
    cardRaised: Color(0xFF222222),
    overlay: Color(0xFF2A2A2A),
    border: Color(0x17FFFFFF),
    borderSoft: Color(0x17FFFFFF),
    borderFaint: Color(0x0DFFFFFF),
    highlight: Color(0x0FFFFFFF),
    text: Color(0xFFF6F6F4),
    textMuted: Color(0xFFA9A9A5),
    textFaint: Color(0xFF85857F),
    accent: Color(0xFFFFFFFF),
    accentSoft: Color(0xFF222222),
    tint: Color(0xFF222222),
    emerald: Color(0xFF8FD6A9),
    amber: Color(0xFFECC07A),
    red: Color(0xFFFF8573),
    sky: Color(0xFFF6F6F4),
    violet: Color(0xFFD2D2CE),
    onAccent: Color(0xFF111111),
    inputFill: Color(0xFF171717),
    inputFillDark: Color(0x08FFFFFF),
    pressedFill: Color(0x0FFFFFFF),
    overlayScrim: Color(0xA6000000),
    shimmerBase: Color(0xFF1A1A1A),
    shimmerHighlight: Color(0xFF2A2A2A),
    successTint: Color(0x1F8FD6A9),
    errorTint: Color(0x1FFF8573),
    infoTint: Color(0x14FFFFFF),
  );

  static const AppPalette current = dark;

  /// Text on white. A const, for const widgets.
  static const ink = Color(0xFF111111);
}

/// Design tokens — mirror of the web admin, premium-tuned.
/// Static getters resolve against [AppPalette.current]; light/dark aware.
class AppColors {
  static Color get background => AppPalette.current.background;
  static Color get card => AppPalette.current.card;
  static Color get cardRaised => AppPalette.current.cardRaised;
  static Color get overlay => AppPalette.current.overlay;
  static Color get border => AppPalette.current.border;
  static Color get borderSoft => AppPalette.current.borderSoft;
  static Color get borderFaint => AppPalette.current.borderFaint;
  static Color get highlight => AppPalette.current.highlight;
  static Color get text => AppPalette.current.text;
  static Color get textMuted => AppPalette.current.textMuted;
  static Color get textFaint => AppPalette.current.textFaint;
  static Color get accent => AppPalette.current.accent;
  static Color get accentSoft => AppPalette.current.accentSoft;
  static Color get tint => AppPalette.current.tint;

  static Color get emerald => AppPalette.current.emerald;
  static Color get amber => AppPalette.current.amber;
  static Color get red => AppPalette.current.red;
  static Color get sky => AppPalette.current.sky;
  static Color get violet => AppPalette.current.violet;

  // Derived tokens
  static Color get onAccent => AppPalette.current.onAccent;
  static Color get inputFill => AppPalette.current.inputFill;
  static Color get inputFillDark => AppPalette.current.inputFillDark;
  static Color get pressedFill => AppPalette.current.pressedFill;
  static Color get overlayScrim => AppPalette.current.overlayScrim;

  // Skeleton shimmer
  static Color get shimmerBase => AppPalette.current.shimmerBase;
  static Color get shimmerHighlight => AppPalette.current.shimmerHighlight;

  // Toast tints
  static Color get successTint => AppPalette.current.successTint;
  static Color get errorTint => AppPalette.current.errorTint;
  static Color get infoTint => AppPalette.current.infoTint;
}

/// Panel colours for clients: the only bright fills in the app. Clients have
/// no stored colour, so the id picks one and it never changes.
class ClientColor {
  const ClientColor(this.fill, this.ink);

  final Color fill;
  final Color ink;

  static const all = [
    ClientColor(Color(0xFFDD7A3C), Color(0xFF1B1009)),
    ClientColor(Color(0xFFF1E8DA), Color(0xFF2A1A12)),
    ClientColor(Color(0xFF1F4379), Color(0xFFF2F6FF)),
    ClientColor(Color(0xFF25593F), Color(0xFFEEFAF2)),
    ClientColor(Color(0xFFB9D4EA), Color(0xFF10243A)),
  ];

  /// [key] is the client id, or the name when a row carries no id.
  static ClientColor of(Object? key) {
    final n = key is num ? key.toInt() : int.tryParse('$key');
    if (n != null) return all[n.abs() % all.length];
    final sum = '$key'.codeUnits.fold(0, (a, b) => a + b);
    return all[sum % all.length];
  }
}

/// Shared design constants.
class AppRadius {
  static const double xxs = 2;
  static const double sm = 10;
  static const double md = 16;
  static const double lg = 20;
  static const double xl = 24;
  static const double sheet = 28;

  /// Filled text boxes (search, line items). Buttons are pills.
  static const double input = 16;
  static const double pill = 999;

  static BorderRadius get xxsAll => BorderRadius.circular(xxs);
  static BorderRadius get smAll => BorderRadius.circular(sm);
  static BorderRadius get mdAll => BorderRadius.circular(md);
  static BorderRadius get lgAll => BorderRadius.circular(lg);
  static BorderRadius get xlAll => BorderRadius.circular(xl);
  static BorderRadius get inputAll => BorderRadius.circular(input);
  static BorderRadius get sheetAll => BorderRadius.circular(sheet);
  static BorderRadius get pillAll => BorderRadius.circular(pill);
}

class AppSpacing {
  static const double xs = 4;
  static const double xs2 = 6;
  static const double sm = 8;
  static const double sm2 = 10;
  static const double md = 12;
  static const double md2 = 14;
  static const double lg = 16;
  static const double xl = 24;
  static const double xxl = 32;
}

/// Motion tokens. Pages, sheets and reveals: [out], long and soft landing.
/// Presses and colour changes: 120–220ms ease-out.
/// Small moving parts (thumbs, knobs, chips, checks, digits): [spring].
/// Crossfades, collapses, sheets: [soft]. Respect [reduce].
class AppMotion {
  static const Duration instant = Duration(milliseconds: 100);
  static const Duration fast = Duration(milliseconds: 120);
  static const Duration base = Duration(milliseconds: 180);
  static const Duration slow = Duration(milliseconds: 220);

  static const Curve ease = Curves.easeOutCubic;
  static const Curve emphasized = Curves.easeOutQuint;
  static const Curve enter = Curves.easeOutCubic;
  static const Curve exit = Curves.easeInCubic;

  /// The house curve: leaves fast, lands very softly.
  static const Curve out = Cubic(.16, 1, .3, 1);

  static const Duration push = Duration(milliseconds: 500);
  static const Duration pop = Duration(milliseconds: 400);
  static const Duration sheet = Duration(milliseconds: 600);
  static const Duration bloom = Duration(milliseconds: 600);

  /// Light spring from rest (ζ≈0.55, ~12% overshoot). Small things only.
  static const Curve spring = _SpringCurve();

  /// Critically damped — no overshoot.
  static const Curve soft = _SoftCurve();

  static const Duration springDuration = Duration(milliseconds: 650);
  static const Duration softDuration = Duration(milliseconds: 500);

  /// True when the OS asks for reduced motion: jump to end state.
  static bool reduce(BuildContext context) =>
      MediaQuery.maybeDisableAnimationsOf(context) ?? false;

  /// Standard page route. See [pageTransition].
  static Route<T> page<T extends Object?>(Widget page) {
    return PageRouteBuilder<T>(
      transitionDuration: push,
      reverseTransitionDuration: pop,
      pageBuilder: (_, _, _) => page,
      transitionsBuilder: pageTransition,
    );
  }

  /// Opens [page] by growing it out of the coloured panel at [from] (global
  /// coordinates). Falls back to the standard page route.
  static Route<T> bloomPage<T extends Object?>(Widget page, Rect? from) {
    if (from == null) return AppMotion.page<T>(page);
    return PageRouteBuilder<T>(
      transitionDuration: bloom,
      reverseTransitionDuration: pop,
      pageBuilder: (_, _, _) => page,
      transitionsBuilder: (context, animation, secondary, child) {
        if (reduce(context)) {
          return FadeTransition(opacity: animation, child: child);
        }
        final grow = animation.drive(CurveTween(curve: out));
        return FadeTransition(
          opacity: animation.drive(CurveTween(curve: const Interval(0, 0.18))),
          child: ClipRRect(
            clipper: _BloomClipper(grow, from),
            clipBehavior: Clip.antiAlias,
            child: pageTransition(
              context,
              kAlwaysCompleteAnimation,
              secondary,
              child,
            ),
          ),
        );
      },
    );
  }

  /// Incoming page travels in from a third of the way right while it fades
  /// up; the page beneath drifts left and dims. Reduced motion: fade only.
  static Widget pageTransition(
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondary,
    Widget child,
  ) {
    if (reduce(context)) {
      return FadeTransition(opacity: animation, child: child);
    }
    // Following the same curve back keeps an interrupted or swiped pop smooth.
    final move = animation.drive(CurveTween(curve: out));
    final under = secondary.drive(CurveTween(curve: out));
    return SlideTransition(
      position: under.drive(
        Tween(begin: Offset.zero, end: const Offset(-0.12, 0)),
      ),
      child: FadeTransition(
        opacity: under.drive(Tween(begin: 1, end: 0.3)),
        child: FadeTransition(
          opacity: animation.drive(
            CurveTween(curve: const Interval(0, 0.4, curve: Curves.easeOut)),
          ),
          child: SlideTransition(
            position: move.drive(
              Tween(begin: const Offset(0.34, 0), end: Offset.zero),
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

class _BloomClipper extends CustomClipper<RRect> {
  _BloomClipper(this.grow, this.from) : super(reclip: grow);

  final Animation<double> grow;
  final Rect from;

  @override
  RRect getClip(Size size) => RRect.lerp(
    RRect.fromRectAndRadius(from, const Radius.circular(30)),
    RRect.fromRectAndRadius(Offset.zero & size, Radius.zero),
    grow.value,
  )!;

  @override
  bool shouldReclip(_BloomClipper old) => old.from != from;
}

/// Goes up each time a home tab is shown, so the tab's numbers and charts
/// replay their entrance. 0 outside the home tabs.
class MotionEpoch extends InheritedWidget {
  const MotionEpoch({super.key, required this.epoch, required super.child});

  final int epoch;

  static int of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<MotionEpoch>()?.epoch ?? 0;

  @override
  bool updateShouldNotify(MotionEpoch old) => old.epoch != epoch;
}

class _SpringCurve extends Curve {
  const _SpringCurve();

  static double _raw(double t) =>
      1 -
      math.exp(-6.5 * t) *
          (math.cos(9.86 * t) + (6.5 / 9.86) * math.sin(9.86 * t));

  @override
  double transformInternal(double t) => _raw(t) / _raw(1);
}

class _SoftCurve extends Curve {
  const _SoftCurve();

  static double _raw(double t) => 1 - math.exp(-7 * t) * (1 + 7 * t);

  @override
  double transformInternal(double t) => _raw(t) / _raw(1);
}

/// Phosphor icon set (MIT, phosphor-icons/core) — vendored Phosphor-Bold +
/// Phosphor-Fill TTFs in assets/fonts. phosphor_flutter package is broken on
/// Flutter 3.47 (IconData became a final class), so icons are plain consts.
class Phosphor {
  const Phosphor._();

  static const gauge = IconData(
    0xe628,
    fontFamily: 'PhosphorBold',
    matchTextDirection: true,
  );
  static const userFocus = IconData(
    0xe6fc,
    fontFamily: 'PhosphorBold',
    matchTextDirection: true,
  );
  static const fileText = IconData(
    0xe23a,
    fontFamily: 'PhosphorBold',
    matchTextDirection: true,
  );
  static const receipt = IconData(
    0xe3ec,
    fontFamily: 'PhosphorBold',
    matchTextDirection: true,
  );
  static const squaresFour = IconData(
    0xe464,
    fontFamily: 'PhosphorBold',
    matchTextDirection: true,
  );
  static const phone = IconData(
    0xe3b8,
    fontFamily: 'PhosphorBold',
    matchTextDirection: true,
  );
  static const whatsappLogo = IconData(
    0xe5d0,
    fontFamily: 'PhosphorFill',
    matchTextDirection: true,
  );
}

/// MaterialPageRoute uses the same motion as [AppMotion.page].
class SlideRightPageTransitionsBuilder extends PageTransitionsBuilder {
  const SlideRightPageTransitionsBuilder();

  @override
  Duration get transitionDuration => AppMotion.push;

  @override
  Duration get reverseTransitionDuration => AppMotion.pop;

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => AppMotion.pageTransition(context, animation, secondaryAnimation, child);
}

/// Surfaces. On a near-black ground a lighter fill lifts a card; no outline or
/// shadow is needed.
class AppElevation {
  static BoxDecoration get card =>
      BoxDecoration(color: AppColors.card, borderRadius: AppRadius.xlAll);
}

/// Typography helpers. One family, Bricolage Grotesque: hierarchy comes from
/// size, and big text gets lighter, not bolder.
class AppText {
  static const family = 'Bricolage';

  /// Tabular figures — money, KPIs, dates, counters. Stops width jitter.
  static TextStyle tabular(TextStyle style) =>
      style.copyWith(fontFeatures: const [FontFeature.tabularFigures()]);

  /// Headings, numbers and money. Above 20 px it thins out and tightens, and
  /// asks the font for its large-size drawing.
  static TextStyle display(TextStyle style, {bool tabular = true}) {
    final size = style.fontSize ?? 16;
    final weight = size >= 28
        ? FontWeight.w300
        : size >= 20
        ? FontWeight.w400
        : style.fontWeight ?? FontWeight.w500;
    return style.copyWith(
      fontFamily: family,
      fontWeight: weight,
      letterSpacing:
          size *
          (size >= 28
              ? -0.045
              : size >= 20
              ? -0.03
              : -0.01),
      fontFeatures: tabular ? const [FontFeature.tabularFigures()] : null,
      fontVariations: [
        FontVariation('opsz', size.clamp(12, 96).toDouble()),
        FontVariation.weight(weight.value.toDouble()),
      ],
    );
  }
}

class AppTheme {
  static ThemeData get dark {
    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      fontFamily: AppText.family,
    );
    TextStyle body(
      double size, {
      Color? color,
      FontWeight? weight,
      double? height,
      double? spacing,
    }) => TextStyle(
      fontFamily: AppText.family,
      fontSize: size,
      color: color ?? AppColors.text,
      fontWeight: weight,
      height: height,
      letterSpacing: spacing,
      fontFeatures: const [FontFeature.tabularFigures()],
    );

    TextStyle display(double size, {FontWeight? weight}) => AppText.display(
      TextStyle(fontSize: size, color: AppColors.text, fontWeight: weight),
    );

    UnderlineInputBorder line(Color color, [double width = 1]) =>
        UnderlineInputBorder(
          borderSide: BorderSide(color: color, width: width),
        );

    return base.copyWith(
      scaffoldBackgroundColor: AppColors.background,
      colorScheme: ColorScheme.dark(
        primary: AppColors.accent,
        onPrimary: AppColors.onAccent,
        surface: AppColors.card,
        onSurface: AppColors.text,
        onSurfaceVariant: AppColors.textMuted,
        outline: AppColors.border,
        error: AppColors.red,
        onError: AppColors.onAccent,
      ),
      pageTransitionsTheme: PageTransitionsTheme(
        builders: {
          for (final platform in TargetPlatform.values)
            platform: const SlideRightPageTransitionsBuilder(),
        },
      ),
      textTheme: base.textTheme.copyWith(
        bodyLarge: body(16, color: AppColors.text),
        bodyMedium: body(14, color: AppColors.text),
        bodySmall: body(12, color: AppColors.textMuted),
        displayLarge: display(56),
        displayMedium: display(44),
        displaySmall: display(34),
        headlineLarge: display(30),
        headlineMedium: display(26),
        headlineSmall: display(22),
        titleLarge: display(24),
        titleMedium: display(16),
        titleSmall: display(14),
        labelLarge: body(
          13,
          color: AppColors.textMuted,
          weight: FontWeight.w500,
        ),
        labelMedium: body(
          11,
          color: AppColors.textMuted,
          weight: FontWeight.w500,
        ),
        labelSmall: body(
          9,
          color: AppColors.textFaint,
          weight: FontWeight.w500,
          spacing: 1.2,
        ),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: display(20),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AppColors.accent,
          textStyle: body(14, weight: FontWeight.w500),
          shape: const StadiumBorder(),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.text,
          backgroundColor: AppColors.cardRaised,
          side: BorderSide.none,
          textStyle: body(14, weight: FontWeight.w500),
          minimumSize: const Size(0, 44),
          shape: const StadiumBorder(),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.accent,
          foregroundColor: AppColors.onAccent,
          textStyle: body(14, weight: FontWeight.w500),
          minimumSize: const Size(0, 44),
          shape: const StadiumBorder(),
        ),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: AppColors.cardRaised,
        surfaceTintColor: Colors.transparent,
        elevation: 12,
        shadowColor: Colors.black,
        textStyle: body(14, weight: FontWeight.w500),
        shape: RoundedRectangleBorder(borderRadius: AppRadius.lgAll),
      ),
      switchTheme: SwitchThemeData(
        // An empty icon keeps the knob the same size on and off.
        thumbIcon: const WidgetStatePropertyAll(Icon(null)),
        thumbColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected)
              ? AppColors.onAccent
              : const Color(0xFF8B8B86),
        ),
        trackColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected)
              ? AppColors.accent
              : AppColors.cardRaised,
        ),
        trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
      ),
      checkboxTheme: CheckboxThemeData(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
        side: BorderSide(color: AppColors.textFaint, width: 1.5),
        fillColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? AppColors.accent : null,
        ),
        checkColor: WidgetStatePropertyAll(AppColors.onAccent),
      ),
      datePickerTheme: DatePickerThemeData(
        backgroundColor: AppColors.card,
        surfaceTintColor: Colors.transparent,
        headerBackgroundColor: AppColors.card,
        headerForegroundColor: AppColors.text,
        shape: RoundedRectangleBorder(borderRadius: AppRadius.sheetAll),
        dayShape: const WidgetStatePropertyAll(CircleBorder()),
        todayBorder: BorderSide(color: AppColors.accent),
        rangeSelectionBackgroundColor: AppColors.border,
        // Two dates with their years must fit a 360 wide phone at the largest text size.
        rangePickerHeaderHeadlineStyle: body(15),
      ),
      cardTheme: CardThemeData(
        color: AppColors.card,
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: AppRadius.xlAll),
      ),
      // Fields sit on a line, not in a box: the line turns white on focus.
      inputDecorationTheme: InputDecorationTheme(
        filled: false,
        hintStyle: body(17, color: AppColors.textFaint),
        labelStyle: body(14, color: AppColors.textMuted),
        floatingLabelStyle: body(14, color: AppColors.textMuted),
        errorStyle: body(12.5, color: AppColors.red),
        prefixIconColor: AppColors.textFaint,
        suffixIconColor: AppColors.textMuted,
        contentPadding: const EdgeInsets.symmetric(vertical: 12),
        border: line(AppColors.border),
        enabledBorder: line(AppColors.border),
        disabledBorder: line(AppColors.borderFaint),
        focusedBorder: line(AppColors.accent, 1.5),
        errorBorder: line(AppColors.red),
        focusedErrorBorder: line(AppColors.red, 1.5),
      ),
      dividerTheme: DividerThemeData(color: AppColors.borderSoft),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: AppColors.accent,
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: AppColors.overlay,
        contentTextStyle: body(13),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: AppRadius.lgAll),
      ),
      listTileTheme: ListTileThemeData(
        textColor: AppColors.text,
        iconColor: AppColors.textMuted,
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: AppColors.card,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: AppRadius.sheetAll),
        titleTextStyle: display(19),
        contentTextStyle: body(14, color: AppColors.textMuted, height: 1.45),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: Colors.transparent,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppRadius.sheet),
          ),
        ),
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: AppColors.text,
        unselectedLabelColor: AppColors.textFaint,
        dividerColor: AppColors.border,
        indicatorColor: AppColors.text,
        indicatorSize: TabBarIndicatorSize.label,
        labelStyle: body(14, weight: FontWeight.w500),
        unselectedLabelStyle: body(14, weight: FontWeight.w500),
      ),
      textSelectionTheme: TextSelectionThemeData(
        cursorColor: AppColors.accent,
        selectionColor: AppColors.accent.withValues(alpha: 0.25),
        selectionHandleColor: AppColors.accent,
      ),
    );
  }
}

/// White pill: the one main action on a screen.
class AccentButton extends StatelessWidget {
  const AccentButton({
    super.key,
    required this.child,
    this.onPressed,
    this.busy = false,
    this.height = 54,
    this.padding,
    this.backgroundColor,
  });

  final Widget child;
  final VoidCallback? onPressed;

  /// Shows a spinner in place of the label and ignores taps.
  final bool busy;
  final double height;
  final EdgeInsetsGeometry? padding;
  final Color? backgroundColor;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null || busy;
    return Opacity(
      opacity: enabled ? 1 : 0.5,
      child: Pressable(
        onPressed: busy ? null : onPressed,
        borderRadius: AppRadius.pillAll,
        child: Container(
          height: height,
          padding:
              padding ?? EdgeInsets.symmetric(horizontal: height < 54 ? 18 : 0),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: backgroundColor ?? AppColors.accent,
            borderRadius: AppRadius.pillAll,
          ),
          child: DefaultTextStyle.merge(
            style: TextStyle(
              color: AppColors.onAccent,
              fontSize: 16,
              fontWeight: FontWeight.w500,
              fontFamily: 'Bricolage',
            ),
            child: BusySwap(busy: busy, child: child),
          ),
        ),
      ),
    );
  }
}

/// Grey pill beside or below the main action.
class GhostButton extends StatelessWidget {
  const GhostButton({
    super.key,
    required this.child,
    this.onPressed,
    this.busy = false,
    this.height = 54,
    this.borderColor,
    this.textColor,
  });

  final Widget child;
  final VoidCallback? onPressed;

  /// Shows a spinner in place of the label and ignores taps.
  final bool busy;
  final double height;
  final Color? borderColor;
  final Color? textColor;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null || busy;
    return Opacity(
      opacity: enabled ? 1 : 0.5,
      child: Pressable(
        onPressed: busy ? null : onPressed,
        borderRadius: AppRadius.pillAll,
        child: Container(
          height: height,
          padding: EdgeInsets.symmetric(horizontal: height < 54 ? 18 : 0),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: AppColors.cardRaised,
            border: borderColor == null
                ? null
                : Border.all(color: borderColor!),
            borderRadius: AppRadius.pillAll,
          ),
          child: DefaultTextStyle.merge(
            style: TextStyle(
              color: textColor ?? AppColors.text,
              fontSize: 16,
              fontWeight: FontWeight.w500,
              fontFamily: 'Bricolage',
            ),
            child: BusySwap(busy: busy, child: child),
          ),
        ),
      ),
    );
  }
}

/// Press interaction: shrinks at once, comes back softly, with a haptic tap.
class Pressable extends StatefulWidget {
  const Pressable({
    super.key,
    required this.child,
    this.onPressed,
    this.onLongPress,
    this.borderRadius,
    this.haptic = true,
    this.scale = 0.97,
  });

  final Widget child;
  final VoidCallback? onPressed;
  final VoidCallback? onLongPress;
  final BorderRadius? borderRadius;
  final bool haptic;
  final double scale;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final content = AnimatedScale(
      scale: _pressed ? widget.scale : 1,
      duration: _pressed ? AppMotion.fast : const Duration(milliseconds: 350),
      curve: AppMotion.out,
      child: widget.child,
    );
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: widget.onPressed == null
          ? null
          : () {
              if (widget.haptic) Haptic.tap();
              widget.onPressed?.call();
            },
      onLongPress: widget.onLongPress == null
          ? null
          : () {
              if (widget.haptic) Haptic.medium();
              widget.onLongPress?.call();
            },
      onTapDown: (_) => setState(() => _pressed = true),
      onTapUp: (_) => setState(() => _pressed = false),
      onTapCancel: () => setState(() => _pressed = false),
      child: content,
    );
  }
}

/// Haptic feedback wrapper — call on taps, selections, and key interactions.
class Haptic {
  /// Light tap — tab switches, card taps, filter chips.
  static void tap() => HapticFeedback.lightImpact();

  /// Medium — long press, bulk select toggle.
  static void medium() => HapticFeedback.mediumImpact();

  /// Success — pull-to-refresh complete, action completed.
  static void success() => HapticFeedback.heavyImpact();
}

/// Wraps child to dismiss keyboard on tap outside text fields.
class UnfocusOnTap extends StatelessWidget {
  const UnfocusOnTap({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => FocusScope.of(context).unfocus(),
      behavior: HitTestBehavior.translucent,
      child: child,
    );
  }
}
