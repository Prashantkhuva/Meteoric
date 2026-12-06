import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Dual palette — dark (default) + monochrome light.
/// [AppPalette.current] resolves per active theme mode; [AppColors] reads it.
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
    required this.navyDeep,
    required this.emerald,
    required this.amber,
    required this.red,
    required this.sky,
    required this.violet,
    required this.starGold,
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
  final Color navyDeep;
  final Color emerald;
  final Color amber;
  final Color red;
  final Color sky;
  final Color violet;
  final Color starGold;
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

  static const AppPalette dark = AppPalette(
    background: Color(0xFF070707),
    card: Color(0xFF0E0E10),
    cardRaised: Color(0xFF141416),
    overlay: Color(0xFF1A1A1A),
    border: Color(0x14FFFFFF), // white @ 8%
    borderSoft: Color(0x0DFFFFFF), // white @ 5%
    borderFaint: Color(0x08FFFFFF), // white @ 3%
    highlight: Color(0x0FFFFFFF), // white @ 6% — top edge
    text: Color(0xD9FFFFFF), // white @ 85%
    textMuted: Color(0x80FFFFFF), // white @ 50%
    textFaint: Color(0x4DFFFFFF), // white @ 30%
    accent: Color(0xFFFFFFFF), // monochrome white
    accentSoft: Color(0x14FFFFFF), // white @ 8% — chips / indicators
    tint: Color(0x14FFFFFF), // white @ 8% — stat tile fill
    navyDeep: Color(0xFF2C3961), // gradient end
    emerald: Color(0xFF34D399),
    amber: Color(0xFFFBBF24),
    red: Color(0xFFF87171),
    sky: Color(0xFF38BDF8),
    violet: Color(0xFFA78BFA),
    starGold: Color(0xFFF5C451),
    onAccent: Color(0xFF121212),
    inputFill: Color(0x99000000),
    inputFillDark: Color(0x08FFFFFF),
    pressedFill: Color(0x0FFFFFFF),
    overlayScrim: Color(0x99000000),
    shimmerBase: Color(0xFF1A1A1A),
    shimmerHighlight: Color(0xFF2A2A2A),
    successTint: Color(0x1A34D399), // emerald @ 10%
    errorTint: Color(0x1AF87171), // red @ 10%
    infoTint: Color(0x1AFFFFFF), // white @ 10%
  );

  /// Light — refined: cool grey canvas, white cards, ink text, navy accent.
  /// Mirrors mobile/design/admin-redesign.html :root tokens.
  static const AppPalette light = AppPalette(
    background: Color(0xFFF4F5F7),
    card: Color(0xFFFFFFFF),
    cardRaised: Color(0xFFFAFAFB),
    overlay: Color(0xFFEEF0F3), // pressed / grouped tray
    border: Color(0x14101828), // ink @ 8%
    borderSoft: Color(0x0D101828), // ink @ 5%
    borderFaint: Color(0x08101828), // ink @ 3%
    highlight: Color(0xFFFFFFFF),
    text: Color(0xFF101423),
    textMuted: Color(0xFF5D6372),
    textFaint: Color(0xFF9BA1AD),
    accent: Color(0xFF37477C), // navy — primary CTA / active states
    accentSoft: Color(0x1437477C), // navy @ 8%
    tint: Color(0xFFEEF1F8),
    navyDeep: Color(0xFF232E52), // hero gradient end
    emerald: Color(0xFF0F9F6E),
    amber: Color(0xFFC27803),
    red: Color(0xFFD63B3B),
    sky: Color(0xFF2F6FDB),
    violet: Color(0xFF6E56CF),
    starGold: Color(0xFFB7791F),
    onAccent: Color(0xFFFFFFFF),
    inputFill: Color(0xFFF1F2F5),
    inputFillDark: Color(0x05000000),
    pressedFill: Color(0x0A101828),
    overlayScrim: Color(0x6B0A0E1C),
    shimmerBase: Color(0xFFECEEF1),
    shimmerHighlight: Color(0xFFF7F8FA),
    successTint: Color(0x1A0F9F6E),
    errorTint: Color(0x1AD63B3B),
    infoTint: Color(0x1A37477C),
  );

  static AppPalette current = light;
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
  static Color get navyDeep => AppPalette.current.navyDeep;

  static Color get emerald => AppPalette.current.emerald;
  static Color get amber => AppPalette.current.amber;
  static Color get red => AppPalette.current.red;
  static Color get sky => AppPalette.current.sky;
  static Color get violet => AppPalette.current.violet;
  static Color get starGold => AppPalette.current.starGold;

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

/// Theme mode controller — locked to light. Kept for API compatibility.
class ThemeController {
  ThemeController._();

  static final ValueNotifier<ThemeMode> mode = ValueNotifier(ThemeMode.light);

  static Future<void> load() async {
    mode.value = ThemeMode.light;
    _resolvePalette();
  }

  static Future<void> set(ThemeMode value) async {
    // Light-only — ignore external requests to change.
    mode.value = ThemeMode.light;
    _resolvePalette();
  }

  static bool isDark(BuildContext context) => false;

  static void _resolvePalette() {
    AppPalette.current = AppPalette.light;
  }
}

/// Shared design constants.
class AppRadius {
  static const double xxs = 2;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 20;
  static const double sheet = 24;

  /// Inputs and buttons (mockup: 14).
  static const double input = 14;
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

/// Motion tokens. Nav, pages, dialogs: 120–220ms ease-out.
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

  /// Light spring from rest (ζ≈0.55, ~12% overshoot). Small things only.
  static const Curve spring = _SpringCurve();

  /// Critically damped — no overshoot.
  static const Curve soft = _SoftCurve();

  static const Duration springDuration = Duration(milliseconds: 650);
  static const Duration softDuration = Duration(milliseconds: 500);

  /// True when the OS asks for reduced motion: jump to end state.
  static bool reduce(BuildContext context) =>
      MediaQuery.maybeDisableAnimationsOf(context) ?? false;

  /// Standard page route: 300ms push, 220ms pop. See [pageTransition].
  static Route<T> page<T extends Object?>(Widget page) {
    return PageRouteBuilder<T>(
      transitionDuration: const Duration(milliseconds: 300),
      reverseTransitionDuration: slow,
      pageBuilder: (_, _, _) => page,
      transitionsBuilder: pageTransition,
    );
  }

  /// Incoming page slides 8% in from the right and fades up (ease-out quint);
  /// the page beneath drifts 4% left. Reduced motion: fade only.
  static Widget pageTransition(
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondary,
    Widget child,
  ) {
    final curved = CurvedAnimation(
      parent: animation,
      curve: emphasized,
      reverseCurve: exit,
    );
    if (reduce(context)) return FadeTransition(opacity: curved, child: child);
    final under = CurvedAnimation(
      parent: secondary,
      curve: emphasized,
      reverseCurve: exit,
    );
    return SlideTransition(
      position: Tween(
        begin: Offset.zero,
        end: const Offset(-0.04, 0),
      ).animate(under),
      child: FadeTransition(
        opacity: curved,
        child: SlideTransition(
          position: Tween(
            begin: const Offset(0.08, 0),
            end: Offset.zero,
          ).animate(curved),
          child: child,
        ),
      ),
    );
  }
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
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => AppMotion.pageTransition(context, animation, secondaryAnimation, child);
}

/// Soft drop shadow for elevated hero/CTA cards (light theme).
class AppShadows {
  /// Elevated card — large blur, navy-black @ ~6%.
  static List<BoxShadow> get soft => const [
    BoxShadow(color: Color(0x120B1533), blurRadius: 24, offset: Offset(0, 8)),
  ];

  /// Card shadow — two soft layers (1px contact + 24px ambient), 5% each.
  static List<BoxShadow> get subtle => const [
    BoxShadow(color: Color(0x0D101828), blurRadius: 2, offset: Offset(0, 1)),
    BoxShadow(color: Color(0x0D101828), blurRadius: 24, offset: Offset(0, 8)),
  ];

  /// Deprecated — kept as no-op for compile compatibility.
  static List<BoxShadow> get card => subtle;
}

/// Luminance-stacked surfaces — brighter = higher.
class AppElevation {
  /// Flat card: fill + hairline (borderRadius requires uniform border color).
  static BoxDecoration get card => BoxDecoration(
    color: AppColors.card,
    borderRadius: AppRadius.xlAll,
    border: Border.all(color: AppColors.borderSoft),
    boxShadow: AppShadows.subtle,
  );

  /// Raised surface: brighter fill + slightly stronger border.
  static BoxDecoration get raised => BoxDecoration(
    color: AppColors.cardRaised,
    borderRadius: AppRadius.mdAll,
    border: Border.all(color: AppColors.border),
  );

  /// Pressed: surface lifts one rung (brighter).
  static BoxDecoration get pressed => BoxDecoration(
    color: AppColors.overlay,
    borderRadius: AppRadius.mdAll,
    border: Border.all(color: AppColors.borderSoft),
  );

  /// Card with top-edge inset highlight (Linear technique).
  static BoxDecoration get highlighted => card;
}

/// Typography helpers.
class AppText {
  /// Satoshi has no ₹ glyph; Clash Display does.
  static const fallback = ['Clash Display'];

  /// Tabular figures — money, KPIs, dates, counters. Stops width jitter.
  static TextStyle tabular(TextStyle style) =>
      style.copyWith(fontFeatures: [FontFeature.tabularFigures()]);

  /// Clash Display display — headings, KPI values, money, nav labels.
  static TextStyle display(TextStyle style, {bool tabular = true}) =>
      style.copyWith(
        fontFamily: 'Clash Display',
        fontFeatures: tabular ? [FontFeature.tabularFigures()] : null,
      );

  /// Weight 510 emphasis (between medium and semibold — Linear trick).
  static final TextStyle emphasis = TextStyle(
    fontFamily: 'Satoshi',
    fontFamilyFallback: AppText.fallback,
    color: AppColors.text,
    fontWeight: FontWeight.w500,
    fontFeatures: [
      FontFeature.stylisticSet(3), // single-storey a
    ],
  );
}

class AppTheme {
  static ThemeData get dark => _build(isDark: true);
  static ThemeData get light => _build(isDark: false);

  static ThemeData _build({required bool isDark}) {
    final base = isDark
        ? ThemeData.dark(useMaterial3: true)
        : ThemeData.light(useMaterial3: true);
    final interFeatures = <FontFeature>[
      FontFeature.stylisticSet(3), // single-storey a — Linear look
    ];
    TextStyle inter(
      double size, {
      Color? color,
      FontWeight? weight,
      double? height,
      double? spacing,
      List<FontFeature>? features,
    }) => TextStyle(
      fontFamily: 'Satoshi',
      fontFamilyFallback: AppText.fallback,
      fontSize: size,
      color: color ?? AppColors.text,
      fontWeight: weight,
      height: height,
      letterSpacing: spacing,
      fontFeatures: features ?? interFeatures,
    );

    TextStyle display(
      double size, {
      Color? color,
      FontWeight? weight,
      double? height,
      double? spacing,
    }) => TextStyle(
      fontFamily: 'Clash Display',
      fontSize: size,
      color: color ?? AppColors.text,
      fontWeight: weight,
      height: height,
      letterSpacing: spacing,
      fontFeatures: [FontFeature.tabularFigures()],
    );

    return base.copyWith(
      scaffoldBackgroundColor: AppColors.background,
      colorScheme: isDark
          ? ColorScheme.dark(
              primary: AppColors.accent,
              onPrimary: AppColors.onAccent,
              surface: AppColors.card,
              onSurface: AppColors.text,
              error: AppColors.red,
            )
          : ColorScheme.light(
              primary: AppColors.accent,
              onPrimary: AppColors.onAccent,
              surface: AppColors.card,
              onSurface: AppColors.text,
              error: AppColors.red,
            ),
      pageTransitionsTheme: PageTransitionsTheme(
        builders: {
          for (final platform in TargetPlatform.values)
            platform: const SlideRightPageTransitionsBuilder(),
        },
      ),
      textTheme: base.textTheme.copyWith(
        bodyLarge: inter(16, color: AppColors.text),
        bodyMedium: inter(14, color: AppColors.text),
        bodySmall: inter(12, color: AppColors.textMuted),
        displayLarge: display(56, weight: FontWeight.w700, spacing: -1.5),
        displayMedium: display(44, weight: FontWeight.w700, spacing: -1.2),
        displaySmall: display(34, weight: FontWeight.w700, spacing: -0.8),
        headlineLarge: display(30, weight: FontWeight.w700, spacing: -0.6),
        headlineMedium: display(26, weight: FontWeight.w700, spacing: -0.5),
        headlineSmall: display(22, weight: FontWeight.w600, spacing: -0.3),
        titleLarge: display(24, weight: FontWeight.w700, spacing: -0.5),
        titleMedium: display(16, weight: FontWeight.w600),
        titleSmall: display(14, weight: FontWeight.w600),
        labelLarge: inter(
          13,
          color: AppColors.textMuted,
          weight: FontWeight.w600,
        ),
        labelMedium: inter(
          11,
          color: AppColors.textMuted,
          weight: FontWeight.w500,
        ),
        labelSmall: inter(
          9,
          color: AppColors.textFaint,
          weight: FontWeight.w600,
          spacing: 1.2,
        ),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: display(20, weight: FontWeight.w600, spacing: -0.2),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AppColors.accent,
          textStyle: inter(14, weight: FontWeight.w700),
          shape: RoundedRectangleBorder(borderRadius: AppRadius.mdAll),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.text,
          backgroundColor: AppColors.card,
          side: BorderSide(color: AppColors.border),
          textStyle: inter(14, weight: FontWeight.w700),
          minimumSize: const Size(0, 44),
          shape: RoundedRectangleBorder(borderRadius: AppRadius.mdAll),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.accent,
          foregroundColor: AppColors.onAccent,
          textStyle: inter(14, weight: FontWeight.w700),
          minimumSize: const Size(0, 44),
          shape: RoundedRectangleBorder(borderRadius: AppRadius.mdAll),
        ),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: AppColors.card,
        surfaceTintColor: Colors.transparent,
        elevation: 8,
        shadowColor: const Color(0x33101828),
        textStyle: inter(14, weight: FontWeight.w600),
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.lgAll,
          side: BorderSide(color: AppColors.borderSoft),
        ),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: const WidgetStatePropertyAll(Colors.white),
        trackColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected)
              ? AppColors.accent
              : AppColors.overlay,
        ),
        trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
      ),
      checkboxTheme: CheckboxThemeData(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
        side: BorderSide(color: AppColors.textFaint, width: 1.5),
        fillColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? AppColors.accent : null,
        ),
        checkColor: const WidgetStatePropertyAll(Colors.white),
      ),
      datePickerTheme: DatePickerThemeData(
        backgroundColor: AppColors.card,
        surfaceTintColor: Colors.transparent,
        headerBackgroundColor: AppColors.card,
        headerForegroundColor: AppColors.text,
        shape: RoundedRectangleBorder(borderRadius: AppRadius.sheetAll),
        dayShape: const WidgetStatePropertyAll(CircleBorder()),
        todayBorder: BorderSide(color: AppColors.accent),
      ),
      cardTheme: CardThemeData(
        color: AppColors.card,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.xlAll,
          side: BorderSide(color: AppColors.border),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.card,
        hintStyle: inter(14, color: AppColors.textFaint),
        labelStyle: inter(14, color: AppColors.textMuted),
        floatingLabelStyle: inter(13, color: AppColors.accent),
        prefixIconColor: AppColors.textFaint,
        suffixIconColor: AppColors.textMuted,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md2,
          vertical: AppSpacing.md2,
        ),
        border: OutlineInputBorder(
          borderRadius: AppRadius.inputAll,
          borderSide: BorderSide(color: AppColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputAll,
          borderSide: BorderSide(color: AppColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputAll,
          borderSide: BorderSide(color: AppColors.accent, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputAll,
          borderSide: BorderSide(color: AppColors.red),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputAll,
          borderSide: BorderSide(color: AppColors.red, width: 1.5),
        ),
      ),
      dividerTheme: DividerThemeData(color: AppColors.borderSoft),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: AppColors.accent,
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: AppColors.overlay,
        contentTextStyle: inter(13),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: AppRadius.lgAll),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: AppColors.card,
        indicatorColor: isDark
            ? AppColors.accent.withValues(alpha: 0.14)
            : AppColors.accent.withValues(alpha: 0.08),
        height: 72,
        elevation: 0,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            size: 22,
            color: selected ? AppColors.accent : AppColors.textMuted,
          );
        }),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontFamily: 'Clash Display',
            fontSize: 10,
            fontWeight: FontWeight.w600,
            color: selected ? AppColors.accent : AppColors.textMuted,
          );
        }),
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
        titleTextStyle: display(19, weight: FontWeight.w600),
        contentTextStyle: inter(14, color: AppColors.textMuted, height: 1.45),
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
        labelStyle: inter(14, weight: FontWeight.w700),
        unselectedLabelStyle: inter(14, weight: FontWeight.w700),
      ),
      textSelectionTheme: TextSelectionThemeData(
        cursorColor: AppColors.accent,
        selectionColor: AppColors.accent.withValues(alpha: 0.25),
        selectionHandleColor: AppColors.accent,
      ),
    );
  }
}

/// Accent-filled primary button, matching the web admin's CTA style.
class AccentButton extends StatelessWidget {
  const AccentButton({
    super.key,
    required this.child,
    this.onPressed,
    this.height = 48,
    this.padding,
    this.backgroundColor,
  });

  final Widget child;
  final VoidCallback? onPressed;
  final double height;
  final EdgeInsetsGeometry? padding;
  final Color? backgroundColor;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    return Opacity(
      opacity: enabled ? 1 : 0.5,
      child: Pressable(
        onPressed: onPressed,
        borderRadius: AppRadius.inputAll,
        child: Container(
          height: height,
          padding: padding,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: backgroundColor ?? AppColors.accent,
            borderRadius: AppRadius.inputAll,
          ),
          child: DefaultTextStyle.merge(
            style: TextStyle(
              color: AppColors.onAccent,
              fontSize: 14,
              fontWeight: FontWeight.w700,
              fontFamily: 'Satoshi',
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

/// Outlined secondary button, matching the web admin's ghost style.
class GhostButton extends StatelessWidget {
  const GhostButton({
    super.key,
    required this.child,
    this.onPressed,
    this.height = 48,
    this.borderColor,
    this.textColor,
  });

  final Widget child;
  final VoidCallback? onPressed;
  final double height;
  final Color? borderColor;
  final Color? textColor;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    return Opacity(
      opacity: enabled ? 1 : 0.5,
      child: Pressable(
        onPressed: onPressed,
        borderRadius: AppRadius.inputAll,
        child: Container(
          height: height,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: AppColors.card,
            border: Border.all(color: borderColor ?? AppColors.border),
            borderRadius: AppRadius.inputAll,
          ),
          child: DefaultTextStyle.merge(
            style: TextStyle(
              color: textColor ?? AppColors.text,
              fontSize: 14,
              fontWeight: FontWeight.w700,
              fontFamily: 'Satoshi',
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

/// Press interaction: 0.98 scale + surface lift + haptic. Snappy 120ms.
class Pressable extends StatefulWidget {
  const Pressable({
    super.key,
    required this.child,
    this.onPressed,
    this.onLongPress,
    this.borderRadius,
    this.haptic = true,
    this.scale = 0.98,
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
      duration: AppMotion.fast,
      curve: AppMotion.ease,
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
