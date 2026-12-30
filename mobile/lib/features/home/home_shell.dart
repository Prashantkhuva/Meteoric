import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/biometric_service.dart';
import '../../core/fcm_service.dart';
import '../../core/nav_order.dart';
import '../../core/notification_state.dart';
import '../../core/pin_lock_service.dart';
import '../../core/theme.dart';
import '../../core/update_state.dart';
import '../../core/updater.dart';
import '../../shared/widgets/app_intro.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/update_dialog.dart';
import '../dashboard/dashboard_screen.dart';
import '../leads/leads_screen.dart';
import '../proposals/proposals_screen.dart';
import '../invoices/invoices_screen.dart';
import '../more/more_screen.dart';
import 'app_lock_view.dart';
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

  // Tab switch: 160ms fade + 12px rise. IndexedStack keeps tab state — only
  // opacity/offset animate, children never unmount.
  late final AnimationController _tabFade = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 160),
    value: 1,
  );

  // Replay counter per tab, bumped when the tab is shown again.
  final _epochs = List.filled(5, 0);
  int _shown = -1;
  // Bottom-nav slots, most-opened first (applied on launch). More is always last.
  List<int> _navOrder = NavOrder.defaultOrder;

  static const _tabs = [
    DashboardScreen(),
    LeadsScreen(),
    ProposalsScreen(),
    InvoicesScreen(),
    MoreScreen(),
  ];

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
    homeTab.addListener(_onTabOpened);
    NavOrder.load().then((taps) {
      if (mounted) {
        setState(() => _navOrder = NavOrder.homeFirst(taps));
      }
    });
    FcmService.instance.init();
    if (AppIntro.covering.value) {
      // The entrance played unseen under the logo opening: play it again.
      AppIntro.whenLifted(() {
        if (mounted && !_locked) setState(() => _epochs[homeTab.value]++);
      });
    }
  }

  void _onTabChanged() {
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
      _tabFade.animateTo(
        1,
        duration: const Duration(milliseconds: 380),
        curve: Curves.easeOutCubic,
      );
    }
  }

  void _onTabOpened() => NavOrder.recordOpen(homeTab.value);

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    homeTab.removeListener(_onTabChanged);
    homeTab.removeListener(_onTabOpened);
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
              body: Stack(
                children: [
                  Column(
                    children: [
                      Expanded(
                        child: AnimatedBuilder(
                          animation: _tabFade,
                          builder: (context, child) => Transform.translate(
                            offset: Offset(0, 12 * (1 - _tabFade.value)),
                            child: child,
                          ),
                          child: FadeTransition(
                            opacity: _tabFade,
                            child: IndexedStack(
                              index: index,
                              children: [
                                for (var i = 0; i < _tabs.length; i++)
                                  MotionEpoch(
                                    epoch: _epochs[i],
                                    child: _tabs[i],
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      if (_updater.showShorebirdBanner) _buildShorebirdBanner(),
                    ],
                  ),
                ],
              ),
              bottomNavigationBar: DecoratedBox(
                decoration: BoxDecoration(
                  color: AppColors.card,
                  border: Border(top: BorderSide(color: AppColors.borderSoft)),
                ),
                child: SafeArea(
                  top: false,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
                    child: Stack(
                      children: [
                        // Positioned: the pill expands to fill the Stack and
                        // must not set the nav bar's height.
                        Positioned.fill(child: _navPill(index)),
                        Row(
                          children: [
                            for (final tab in _navOrder) _navSlot(index, tab),
                            _navTab(index, 4, LucideIcons.layout_grid, 'More'),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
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

  Widget _navSlot(int current, int tab) => switch (tab) {
    0 => _navTab(current, 0, LucideIcons.house, 'Home'),
    1 => _navTab(current, 1, LucideIcons.users, 'Leads'),
    2 => _navTab(current, 2, LucideIcons.file_text, 'Proposals'),
    _ => _navTab(current, 3, LucideIcons.receipt, 'Invoices'),
  };

  /// The single active indicator. It slides with a spring to the selected slot.
  Widget _navPill(int current) {
    final slots = [..._navOrder, 4];
    final at = slots.indexOf(current).clamp(0, slots.length - 1);
    return AnimatedAlign(
      duration: AppMotion.reduce(context)
          ? Duration.zero
          : AppMotion.springDuration,
      curve: AppMotion.spring,
      alignment: Alignment(-1 + 2 * at / (slots.length - 1), -1),
      child: FractionallySizedBox(
        widthFactor: 1 / slots.length,
        // Top: the slot is icon box + label; the pill must sit on the icon box.
        child: Align(
          alignment: Alignment.topCenter,
          child: Container(
            width: 54,
            height: 30,
            decoration: BoxDecoration(
              color: AppColors.accent,
              borderRadius: AppRadius.pillAll,
            ),
          ),
        ),
      ),
    );
  }

  /// One bottom-nav slot: vertical cell (indicator pill + icon, label under).
  /// Active state = navy pill behind icon only; label color/weight shifts.
  Widget _navTab(int current, int i, IconData icon, String label) {
    final selected = current == i;
    return Expanded(
      child: Pressable(
        onPressed: () {
          Haptic.tap();
          homeTab.value = i;
        },
        borderRadius: AppRadius.pillAll,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 2),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 54,
                height: 30,
                child: Icon(
                  icon,
                  size: 21,
                  color: selected ? AppColors.onAccent : AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                  fontFamily: 'Satoshi',
                  color: selected ? AppColors.accent : AppColors.textMuted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Compact Shorebird patch banner — sits above the bottom nav.
  Widget _buildShorebirdBanner() {
    final updating = _updater.shorebirdUpdating;
    final restartReady = _updater.shorebirdRestartReady;
    final error = _updater.shorebirdError;

    return Container(
      decoration: BoxDecoration(
        color: AppColors.card,
        border: Border(top: BorderSide(color: AppColors.border)),
      ),
      padding: EdgeInsets.fromLTRB(
        16,
        12,
        16,
        12 + MediaQuery.of(context).padding.bottom,
      ),
      child: SafeArea(
        top: false,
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
                      'Update ready — restart to apply',
                      style: TextStyle(
                        color: AppColors.text,
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        fontFamily: 'Satoshi',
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
                  height: 38,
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
                  SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppColors.accent,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Applying update...',
                      style: TextStyle(
                        color: AppColors.text,
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                  ),
                ],
              ),
            ] else if (error != null) ...[
              Row(
                children: [
                  Icon(
                    LucideIcons.circle_alert,
                    size: 16,
                    color: AppColors.red,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      error,
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12,
                        fontFamily: 'Satoshi',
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
                      'Patch available',
                      style: TextStyle(
                        color: AppColors.text,
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                        fontFamily: 'Satoshi',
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
                      height: 36,
                      onPressed: _updater.dismissShorebird,
                      child: const Text('Later'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: AccentButton(
                      height: 36,
                      onPressed: _updater.applyShorebirdPatch,
                      child: const Text('Apply'),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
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
                      fontWeight: FontWeight.w600,
                      fontFamily: 'Clash Display',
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
                  fontWeight: FontWeight.w600,
                  fontFamily: 'Clash Display',
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Restarting the app…',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 14,
                  fontFamily: 'Satoshi',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
