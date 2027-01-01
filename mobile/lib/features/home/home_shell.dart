import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/biometric_service.dart';
import '../../core/fcm_service.dart';
import '../../core/notification_state.dart';
import '../../core/pin_lock_service.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/update_state.dart';
import '../../core/updater.dart';
import '../../shared/widgets/app_intro.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/update_dialog.dart';
import '../dashboard/dashboard_screen.dart';
import '../leads/leads_screen.dart';
import '../bookings/bookings_screen.dart';
import '../clients/clients_screen.dart';
import '../invoices/invoices_screen.dart';
import '../lead_search/lead_search_screen.dart';
import '../projects/projects_screen.dart';
import '../proposals/proposals_screen.dart';
import 'app_lock_view.dart';
import 'create_sheet.dart';
import 'home_tab.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell>
    with WidgetsBindingObserver, SingleTickerProviderStateMixin {
  final _updater = UpdateState.instance;
  final _notif = NotificationState.instance;
  bool _apkDialogShown = false;
  bool _locked = false;
  DateTime? _lastUnlockTime;

  // Tab switch: a short rise and fade. IndexedStack keeps tab state, so only
  // opacity and offset animate and children never unmount.
  late final AnimationController _tabFade = AnimationController(
    vsync: this,
    duration: AppMotion.pop,
    value: 1,
  );

  // Replay counter per tab, bumped when the tab is shown again.
  final _epochs = List.filled(4, 0);
  int _shown = -1;

  /// Searching for leads spends a paid quota, so only admins get it.
  bool _canSearchLeads = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _updater.addListener(_onUpdateState);
    _notif.addListener(_onUpdateState);
    _notif.startPolling();
    _updater.checkAll();
    _updater.addListener(_onForceUpgrade);
    _checkBiometricOnResume();
    homeTab.addListener(_onTabChanged);
    _loadRole();
    FcmService.instance.init();
    if (AppIntro.covering.value) {
      // The entrance played unseen under the logo opening: play it again.
      AppIntro.whenLifted(() {
        if (mounted && !_locked) setState(() => _epochs[homeTab.value]++);
      });
    }
  }

  Future<void> _loadRole() async {
    final role = await AuthService.myRole;
    if (mounted) {
      setState(
        () => _canSearchLeads = const {
          'admin',
          'superadmin',
        }.contains(role?['role']),
      );
    }
  }

  void _onTabChanged() {
    if (AppMotion.reduce(context)) return;
    _tabFade.forward(from: 0);
  }

  /// After the PIN or fingerprint: replay the dashboard's entrance (numbers,
  /// charts, list) with the tab fade and rise, as when the app opens unlocked.
  void _onUnlocked() {
    _lastUnlockTime = DateTime.now();
    setState(() {
      _locked = false;
      _epochs[homeTab.value]++;
    });
    if (AppMotion.reduce(context)) {
      _tabFade.value = 1;
    } else {
      _tabFade.animateTo(1, duration: AppMotion.push);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    homeTab.removeListener(_onTabChanged);
    _tabFade.dispose();
    _updater.removeListener(_onForceUpgrade);
    _notif.stopPolling();
    _notif.removeListener(_onUpdateState);
    _updater.removeListener(_onUpdateState);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _notif.startPolling();
      _checkBiometricOnResume();
    } else if (state == AppLifecycleState.paused) {
      _notif.stopPolling();
    }
  }

  Future<void> _checkBiometricOnResume() async {
    try {
      // App lock is active when biometric OR PIN is configured. If neither
      // exists, the app is never locked.
      final biometricEnabled = await BiometricService.isEnabled;
      final pinSet = await PinLockService.isSet();
      if (!biometricEnabled && !pinSet) {
        if (mounted) setState(() => _locked = false);
        return;
      }

      // Skip re-locking within 3s of a successful unlock — the native
      // biometric dialog closing can trigger AppLifecycleState.resumed
      // which would otherwise re-lock the app immediately after unlock.
      if (_lastUnlockTime != null &&
          DateTime.now().difference(_lastUnlockTime!) <
              const Duration(seconds: 3)) {
        return;
      }

      if (mounted) {
        // Hold the dashboard hidden behind the lock; it plays its entrance on
        // unlock, the same as a normal open.
        _tabFade.value = 0;
        setState(() => _locked = true);
      }
    } catch (e) {
      debugPrint('[HomeShell] _checkBiometricOnResume error: $e');
    }
  }

  void _onUpdateState() {
    if (mounted) setState(() {});
    // Auto-show APK update dialog once (not if user dismissed)
    if (_updater.hasUpdate && !_apkDialogShown && !_updater.dismissed) {
      _apkDialogShown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _updater.hasUpdate) {
          UpdateDialog.show(context);
        }
      });
    }
    // Auto-start force upgrade download
    if (_updater.forceUpgrade &&
        !_updater.downloading &&
        _updater.update != null) {
      _updater.downloadAndInstall();
    }
  }

  void _onForceUpgrade() {
    if (_updater.forceUpgrade &&
        !_updater.downloading &&
        _updater.update != null) {
      _updater.downloadAndInstall();
    }
  }

  void _showRestartOverlay() {
    if (!mounted) return;
    showAppDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => _RestartCountdown(
        onComplete: () {
          Navigator.of(ctx).pop();
          _nativeRestart();
        },
      ),
    );
  }

  Future<void> _nativeRestart() async {
    try {
      await Updater.restartApp();
    } catch (_) {
      SystemNavigator.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<int>(
      valueListenable: homeTab,
      builder: (context, index, _) {
        if (index != _shown) {
          if (_shown >= 0) _epochs[index]++;
          _shown = index;
        }
        return Stack(
          children: [
            Scaffold(
              // The navigation floats over the content, and the keyboard
              // covers it instead of pushing it up.
              resizeToAvoidBottomInset: false,
              body: Stack(
                children: [
                  Positioned.fill(
                    child: AnimatedBuilder(
                      animation: _tabFade,
                      builder: (context, child) => Transform.translate(
                        offset: Offset(
                          0,
                          14 * (1 - AppMotion.out.transform(_tabFade.value)),
                        ),
                        child: child,
                      ),
                      child: FadeTransition(
                        opacity: _tabFade,
                        child: SafeArea(
                          bottom: false,
                          child: IndexedStack(
                            index: index,
                            children: [
                              for (final (i, tab) in _tabs.indexed)
                                // A tab out of sight must not run its
                                // entrance or shimmer.
                                TickerMode(
                                  enabled: i == index,
                                  child: MotionEpoch(
                                    epoch: _epochs[i],
                                    child: tab,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  Align(
                    alignment: Alignment.bottomCenter,
                    child: ValueListenableBuilder<bool>(
                      valueListenable: navHidden,
                      builder: (context, hidden, nav) => IgnorePointer(
                        ignoring: hidden,
                        child: AnimatedSlide(
                          offset: Offset(0, hidden ? 1 : 0),
                          duration: AppMotion.reduce(context)
                              ? Duration.zero
                              : AppMotion.pop,
                          curve: AppMotion.out,
                          child: nav,
                        ),
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (_updater.showShorebirdBanner)
                            _buildShorebirdBanner(),
                          AppNav(
                            index: index,
                            onSelect: (i) => homeTab.value = i,
                            onCreate: () => showCreateSheet(context),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            // Covers the whole screen (nav bar included) and fades out on
            // unlock so the dashboard eases in instead of snapping.
            Positioned.fill(
              child: AnimatedSwitcher(
                duration: AppMotion.reduce(context)
                    ? Duration.zero
                    : const Duration(milliseconds: 320),
                switchOutCurve: Curves.easeOut,
                transitionBuilder: (child, anim) =>
                    FadeTransition(opacity: anim, child: child),
                child: _locked
                    ? AppLockView(
                        key: const ValueKey('app-lock'),
                        // home_shell already fired the biometric prompt on
                        // resume — auto-firing again stacks two scanner UIs.
                        autoBiometric: false,
                        onUnlocked: _onUnlocked,
                      )
                    : const SizedBox.shrink(key: ValueKey('app-unlocked')),
              ),
            ),
          ],
        );
      },
    );
  }

  List<Widget> get _tabs => [
    const DashboardScreen(),
    Hub(
      title: 'Leads',
      segment: leadsSegment,
      labels: ['Leads', 'Calls', if (_canSearchLeads) 'Find'],
      children: [
        LeadsScreen(canSearchLeads: _canSearchLeads),
        const BookingsScreen(),
        if (_canSearchLeads) const LeadSearchScreen(),
      ],
    ),
    Hub(
      title: 'Clients',
      segment: clientsSegment,
      labels: const ['Clients', 'Projects'],
      children: const [ClientsScreen(), ProjectsScreen()],
    ),
    Hub(
      title: 'Money',
      segment: moneySegment,
      labels: const ['Invoices', 'Proposals'],
      children: const [InvoicesScreen(), ProposalsScreen()],
    ),
  ];

  /// Compact Shorebird patch banner — sits above the bottom nav.
  Widget _buildShorebirdBanner() {
    final updating = _updater.shorebirdUpdating;
    final restartReady = _updater.shorebirdRestartReady;
    final error = _updater.shorebirdError;

    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.overlay,
        borderRadius: BorderRadius.circular(24),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (restartReady) ...[
            Row(
              children: [
                Icon(
                  LucideIcons.circle_check,
                  size: 16,
                  color: AppColors.emerald,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Update ready. Restart to apply it.',
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                ),
                GestureDetector(
                  onTap: _updater.dismissShorebird,
                  child: Icon(
                    LucideIcons.x,
                    size: 16,
                    color: AppColors.textFaint,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: AccentButton(
                height: 44,
                onPressed: () async {
                  final ok = await showConfirmDialog(
                    context,
                    title: 'Restart the app?',
                    message: 'The app restarts to apply the update.',
                    confirmLabel: 'Restart',
                    cancelLabel: 'Later',
                    icon: LucideIcons.rotate_cw,
                  );
                  if (ok) _showRestartOverlay();
                },
                child: const Text('Apply and restart'),
              ),
            ),
          ] else if (updating) ...[
            Row(
              children: [
                const AppSpinner(),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Applying the update',
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                ),
              ],
            ),
          ] else if (error != null) ...[
            Row(
              children: [
                Icon(LucideIcons.circle_alert, size: 16, color: AppColors.red),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    error,
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 12,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                ),
                GestureDetector(
                  onTap: _updater.dismissShorebird,
                  child: Icon(
                    LucideIcons.x,
                    size: 16,
                    color: AppColors.textFaint,
                  ),
                ),
              ],
            ),
          ] else ...[
            // Patch available — compact banner
            Row(
              children: [
                Icon(LucideIcons.download, size: 16, color: AppColors.accent),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'An update is ready',
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                ),
                GestureDetector(
                  onTap: _updater.dismissShorebird,
                  child: Icon(
                    LucideIcons.x,
                    size: 16,
                    color: AppColors.textFaint,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: GhostButton(
                    height: 44,
                    onPressed: _updater.dismissShorebird,
                    child: const Text('Later'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: AccentButton(
                    height: 44,
                    onPressed: _updater.applyShorebirdPatch,
                    child: const Text('Apply'),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _RestartCountdown extends StatefulWidget {
  final VoidCallback onComplete;
  const _RestartCountdown({required this.onComplete});

  @override
  State<_RestartCountdown> createState() => _RestartCountdownState();
}

class _RestartCountdownState extends State<_RestartCountdown> {
  static const _total = 2;
  int _seconds = _total;

  @override
  void initState() {
    super.initState();
    _tick();
  }

  void _tick() {
    if (_seconds <= 0) {
      widget.onComplete();
      return;
    }
    Future.delayed(const Duration(seconds: 1), () {
      if (mounted) {
        setState(() => _seconds--);
        _tick();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      child: Dialog(
        backgroundColor: AppColors.card,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Ring drains once over the whole countdown; number ticks down.
              SizedBox(
                width: 84,
                height: 84,
                child: TweenAnimationBuilder<double>(
                  tween: Tween(begin: 1, end: 0),
                  duration: const Duration(seconds: _total),
                  builder: (context, v, child) => Stack(
                    alignment: Alignment.center,
                    children: [
                      SizedBox.expand(
                        child: CircularProgressIndicator(
                          value: v,
                          strokeWidth: 6,
                          strokeCap: StrokeCap.round,
                          color: AppColors.accent,
                          backgroundColor: AppColors.overlay,
                        ),
                      ),
                      child!,
                    ],
                  ),
                  child: Text(
                    '$_seconds',
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 28,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Text(
                'Update installed',
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 20,
                  fontWeight: FontWeight.w500,
                  fontFamily: 'Bricolage',
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Restarting the app…',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 14,
                  fontFamily: 'Bricolage',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Floating navigation: four tabs around a white "create" button. Content
/// fades into the ground colour behind it.
class AppNav extends StatelessWidget {
  const AppNav({
    super.key,
    required this.index,
    required this.onSelect,
    required this.onCreate,
  });

  final int index;
  final ValueChanged<int> onSelect;
  final VoidCallback onCreate;

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.paddingOf(context).bottom;
    return Container(
      padding: EdgeInsets.fromLTRB(16, 30, 16, inset > 20 ? inset : 20),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            AppColors.background.withValues(alpha: 0),
            AppColors.background,
          ],
          stops: const [0, 0.62],
        ),
      ),
      child: Container(
        padding: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          color: const Color(0xFF1D1D1D),
          borderRadius: AppRadius.pillAll,
        ),
        child: Row(
          children: [
            _slot(context, 0, LucideIcons.house, 'Home'),
            _slot(context, 1, LucideIcons.users, 'Leads'),
            SizedBox(
              width: 62,
              child: Center(
                child: Semantics(
                  button: true,
                  label: 'Create',
                  excludeSemantics: true,
                  child: Pressable(
                    scale: 0.9,
                    onPressed: () {
                      Haptic.tap();
                      onCreate();
                    },
                    child: Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        color: AppColors.accent,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        LucideIcons.plus,
                        size: 23,
                        color: AppColors.onAccent,
                      ),
                    ),
                  ),
                ),
              ),
            ),
            _slot(context, 2, LucideIcons.layers, 'Clients'),
            _slot(context, 3, LucideIcons.wallet, 'Money'),
          ],
        ),
      ),
    );
  }

  Widget _slot(BuildContext context, int i, IconData icon, String label) {
    final selected = index == i;
    return Expanded(
      child: Semantics(
        button: true,
        selected: selected,
        label: label,
        excludeSemantics: true,
        child: Pressable(
          scale: 0.94,
          onPressed: () {
            if (selected) return;
            Haptic.tap();
            onSelect(i);
          },
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 52),
            child: TweenAnimationBuilder<Color?>(
              duration: AppMotion.reduce(context)
                  ? Duration.zero
                  : AppMotion.slow,
              tween: ColorTween(
                end: selected ? AppColors.text : AppColors.textFaint,
              ),
              builder: (_, color, _) => Column(
                mainAxisAlignment: MainAxisAlignment.center,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    icon,
                    size: 21,
                    color: color,
                    // The icon font has one weight: a hairline shadow in the
                    // same colour thickens the stroke of the open tab.
                    shadows: selected
                        ? [Shadow(color: color!, blurRadius: 0.6)]
                        : null,
                  ),
                  const SizedBox(height: 3),
                  Text(
                    label,
                    maxLines: 1,
                    // The labels stay inside the pill at any text size.
                    textScaler: MediaQuery.textScalerOf(context)
                        .clamp(maxScaleFactor: 1.2),
                    style: TextStyle(
                      color: color,
                      fontSize: 12,
                      height: 1.2,
                      fontWeight: FontWeight.w500,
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
