import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_quill/flutter_quill.dart';

import 'core/theme.dart';
import 'core/supabase.dart';
import 'core/notification_service.dart';
import 'core/error_reporter.dart';
import 'core/device_info.dart';
import 'core/data_cache.dart';
import 'features/auth/login_screen.dart';
import 'features/home/home_shell.dart';
import 'features/onboarding/onboarding_screen.dart';
import 'shared/widgets/app_intro.dart';

final _navKey = GlobalKey<NavigatorState>();
final _routeObserver = ErrorRouteObserver();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Independent setup runs in parallel: launch waits for the slowest, not the sum.
  await Future.wait([
    Firebase.initializeApp(),
    AuthService.init(),
    DeviceInfo.init(),
    DataCache.instance.init(),
    ThemeController.load(),
  ]);
  ErrorReporter.init();
  runApp(const MeteoricAdminApp());
  // Off the launch path: it can wait on the notification permission prompt.
  unawaited(NotificationService.instance.init());
}

class MeteoricAdminApp extends StatelessWidget {
  const MeteoricAdminApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Meteoric Admin',
      debugShowCheckedModeBanner: false,
      scrollBehavior: const _NoStretchScroll(),
      theme: AppTheme.light,
      themeMode: ThemeMode.light,
      navigatorKey: _navKey,
      navigatorObservers: [_routeObserver],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        FlutterQuillLocalizations.delegate,
      ],
      supportedLocales: const [Locale('en')],
      // Dense dashboard/nav layouts break past ~1.3x; keep accessibility scaling up to that.
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(
          textScaler: MediaQuery.textScalerOf(context)
              .clamp(maxScaleFactor: 1.3),
        ),
        child: AppIntro(child: child!),
      ),
      home: const AuthGate(),
    );
  }
}

class AuthGate extends StatefulWidget {
  const AuthGate({super.key});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  @override
  Widget build(BuildContext context) {
    if (!AuthService.isSignedIn) return const LoginScreen();

    final user = AuthService.user;
    final onboarded = user?.userMetadata?['onboarding_completed'] ?? true;
    final isSuperadmin = user?.email == 'work.prashantkhuva@gmail.com';

    if (!onboarded && !isSuperadmin) return const OnboardingScreen();
    return const HomeShell();
  }
}

/// No Android 12+ stretch or glow on overscroll: pull-to-refresh shows only
/// its spinner instead of squashing the page.
class _NoStretchScroll extends MaterialScrollBehavior {
  const _NoStretchScroll();

  @override
  Widget buildOverscrollIndicator(
    BuildContext context,
    Widget child,
    ScrollableDetails details,
  ) => child;
}
