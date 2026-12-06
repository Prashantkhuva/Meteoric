import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/biometric_service.dart';
import '../../core/pin_lock_service.dart';
import '../../core/theme.dart';
import '../../shared/widgets/pin_pad.dart';

/// Full-screen premium app lock. Covers the shell when the user must
/// authenticate: PIN keypad, biometric fallback, or both.
///
/// Behaviors:
///  - Auto-fires biometric prompt on mount if available + enabled.
///  - Wrong PIN shakes the dots, clears, and counts a failed attempt.
///  - 5 failed attempts → 30s lockout countdown (no unlock possible).
class AppLockView extends StatefulWidget {
  const AppLockView({super.key, this.autoBiometric = false, this.onUnlocked});

  /// Fire the native biometric prompt once on mount (when available).
  ///
  /// Keep `false` when the host (e.g. home_shell on resume) already fires
  /// biometrics — stacking two prompts can leave the scanner UI stuck.
  final bool autoBiometric;

  /// Called when any unlock method succeeds.
  final VoidCallback? onUnlocked;

  @override
  State<AppLockView> createState() => _AppLockViewState();
}

class _AppLockViewState extends State<AppLockView>
    with SingleTickerProviderStateMixin {
  String _pin = '';
  bool _error = false;
  bool _busy = false;
  int _failures = 0;
  int? _lockoutUntil;
  Timer? _lockoutTimer;

  late final AnimationController _shakeCtl;
  late final Animation<double> _shakeOffset;

  bool _biometricAvailable = false;
  bool _biometricEnabled = false;

  @override
  void initState() {
    super.initState();
    _shakeCtl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 340),
    );
    _shakeOffset = TweenSequence<double>([
      TweenSequenceItem(tween: Tween(begin: 0, end: -10), weight: 1),
      TweenSequenceItem(tween: Tween(begin: -10, end: 10), weight: 2),
      TweenSequenceItem(tween: Tween(begin: 10, end: -6), weight: 2),
      TweenSequenceItem(tween: Tween(begin: -6, end: 6), weight: 2),
      TweenSequenceItem(tween: Tween(begin: 6, end: 0), weight: 1),
    ]).animate(_shakeCtl);
    _loadState();
    if (widget.autoBiometric) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _tryBiometric());
    }
  }

  @override
  void dispose() {
    _shakeCtl.dispose();
    _lockoutTimer?.cancel();
    super.dispose();
  }

  Future<void> _loadState() async {
    final available = await BiometricService.isAvailable;
    final enabled = await BiometricService.isEnabled;
    if (!mounted) return;
    setState(() {
      _biometricAvailable = available;
      _biometricEnabled = enabled;
    });
  }

  bool get _isLockedOut =>
      _lockoutUntil != null &&
      DateTime.now().millisecondsSinceEpoch < _lockoutUntil!;

  int get _lockoutRemaining {
    if (_lockoutUntil == null) return 0;
    final ms = _lockoutUntil! - DateTime.now().millisecondsSinceEpoch;
    return ms > 0 ? (ms / 1000).ceil() : 0;
  }

  Future<void> _tryBiometric() async {
    if (_busy || _isLockedOut || !_biometricAvailable || !_biometricEnabled) {
      return;
    }
    setState(() => _busy = true);
    bool ok = false;
    try {
      ok = await BiometricService.authenticate(reason: 'Unlock Meteoric Admin');
      if (ok && mounted) {
        Haptic.success();
        widget.onUnlocked?.call();
      }
    } catch (e) {
      // Biometric failed or cancelled — leave locked, user can use PIN.
    } finally {
      // Force-dismiss native dialog only on failure/cancel. On success
      // the dialog already closed; calling stopAuthentication() then
      // can trigger a spurious lifecycle event that re-locks the app.
      if (!ok) {
        await BiometricService.stopPrompt();
      }
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _onDigit(String d) async {
    if (_busy || _isLockedOut) return;
    Haptic.tap();
    if (_pin.length >= 4) return;
    setState(() {
      _pin += d;
      _error = false;
    });
    if (_pin.length == 4) {
      await _verify();
    }
  }

  Future<void> _verify() async {
    setState(() => _busy = true);
    final ok = await PinLockService.verify(_pin);
    if (!mounted) return;
    if (ok) {
      setState(() => _busy = false);
      Haptic.success();
      widget.onUnlocked?.call();
      return;
    }
    _failures += 1;
    final lockout = _failures >= 5;
    setState(() {
      _busy = false;
      _error = true;
      _pin = '';
      if (lockout) {
        _lockoutUntil = DateTime.now().millisecondsSinceEpoch + 30 * 1000;
      }
    });
    if (lockout) {
      Haptic.medium();
      _startLockoutCountdown();
    } else {
      _shakeCtl.forward(from: 0);
    }
  }

  void _startLockoutCountdown() {
    _lockoutTimer?.cancel();
    _lockoutTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) {
        _lockoutTimer?.cancel();
        return;
      }
      if (_isLockedOut) {
        setState(() {});
      } else {
        _lockoutTimer?.cancel();
        if (mounted) setState(() => _lockoutUntil = null);
      }
    });
  }

  void _backspace() {
    if (_busy || _isLockedOut || _pin.isEmpty) return;
    Haptic.tap();
    setState(() => _pin = _pin.substring(0, _pin.length - 1));
  }

  @override
  Widget build(BuildContext context) {
    final String message;
    final Color messageColor;
    if (_isLockedOut) {
      message = 'Too many attempts. Try again in $_lockoutRemaining s.';
      messageColor = AppColors.red;
    } else if (_error) {
      message = 'Incorrect PIN';
      messageColor = AppColors.red;
    } else {
      message = 'Enter your 4-digit PIN';
      messageColor = AppColors.textMuted;
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, box) => SingleChildScrollView(
            physics: const ClampingScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(24, 48, 24, 16),
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: box.maxHeight - 64),
              child: Column(
                children: [
                  _buildLogoArea(),
                  const SizedBox(height: 8),
                  AnimatedSwitcher(
                    duration: const Duration(milliseconds: 200),
                    child: Text(
                      message,
                      key: ValueKey(message),
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: messageColor,
                        fontSize: 14,
                        fontWeight: messageColor == AppColors.red
                            ? FontWeight.w700
                            : FontWeight.w400,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  AnimatedBuilder(
                    animation: _shakeCtl,
                    builder: (context, child) => Transform.translate(
                      offset: Offset(_shakeOffset.value, 0),
                      child: child,
                    ),
                    child: _buildDots(),
                  ),
                  const SizedBox(height: 32),
                  _buildKeypad(),
                  const SizedBox(height: 24),
                  _buildBiometricButton(),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLogoArea() {
    return Column(
      children: [
        Semantics(
          label: 'Meteoric logo',
          child: Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: AppColors.accent,
              borderRadius: BorderRadius.circular(18),
              boxShadow: AppShadows.soft,
            ),
            clipBehavior: Clip.antiAlias,
            child: Image.asset('assets/m.png', fit: BoxFit.cover),
          ),
        ).animate().scale(
          duration: 400.ms,
          curve: Curves.easeOutBack,
          begin: const Offset(0.7, 0.7),
          end: const Offset(1, 1),
        ),
        const SizedBox(height: 18),
        Text(
          'Unlock Meteoric Admin',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppColors.text,
            fontSize: 24,
            fontWeight: FontWeight.w600,
            fontFamily: 'Clash Display',
          ),
        ),
      ],
    ).animate().fadeIn(duration: 300.ms);
  }

  Widget _buildDots() => PinDots(filled: _pin.length, error: _error);

  Widget _buildKeypad() =>
      PinKeypad(enabled: !_isLockedOut, onDigit: _onDigit, onBack: _backspace);

  Widget _buildBiometricButton() {
    if (!_biometricAvailable || !_biometricEnabled) {
      return const SizedBox.shrink();
    }
    return SizedBox(
      width: double.infinity,
      height: 50,
      child: FilledButton.tonalIcon(
        onPressed: _busy || _isLockedOut ? null : _tryBiometric,
        icon: const Icon(LucideIcons.fingerprint_pattern, size: 20),
        label: const Text('Use biometrics'),
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.tint,
          foregroundColor: AppColors.accent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          textStyle: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            fontFamily: 'Satoshi',
          ),
        ),
      ),
    ).animate().fadeIn(duration: 400.ms, delay: 200.ms);
  }
}
