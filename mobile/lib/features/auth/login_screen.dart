import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../main.dart';
import '../../shared/widgets/common.dart';
import 'forgot_password_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _loading = false;
  bool _obscure = true;
  String? _error;

  int _attempts = 0;
  DateTime? _lockUntil;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  bool get _locked =>
      _lockUntil != null && DateTime.now().isBefore(_lockUntil!);

  Future<void> _submit() async {
    if (_locked) return;
    // Check locally first: an empty form would only get a vague server error.
    final email = _email.text.trim();
    final missing = email.isEmpty
        ? 'Enter your email.'
        : !email.contains('@')
        ? 'Enter a valid email.'
        : _password.text.isEmpty
        ? 'Enter your password.'
        : null;
    if (missing != null) {
      setState(() => _error = missing);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      await AuthService.signIn(_email.text, _password.text);
      if (mounted) {
        setState(() => _loading = false);
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => const _AuthSuccess()),
        );
      }
    } catch (err) {
      _attempts++;
      if (_attempts >= 5) {
        _lockUntil = DateTime.now().add(const Duration(seconds: 60));
        _attempts = 0;
        if (mounted) {
          setState(() {
            _loading = false;
            _error = 'Too many failed attempts. Locked for 60 seconds.';
          });
        }
        return;
      }
      if (mounted) {
        setState(() {
          _loading = false;
          _error = _friendlyError(err.toString());
        });
      }
    }
  }

  String _friendlyError(String raw) {
    final lower = raw.toLowerCase();
    if (lower.contains('invalid login') ||
        lower.contains('invalid') ||
        lower.contains('credentials')) {
      // Supabase answers the same for a wrong email and a wrong password (so accounts cannot be probed).
      return 'Email or password is incorrect. Check both, or tap Forgot password.';
    }
    if (lower.contains('email not confirmed')) {
      return 'Please confirm your email first.';
    }
    if (lower.contains('rate limit') || lower.contains('429')) {
      return 'Too many attempts. Please try again later.';
    }
    if (lower.contains('network') ||
        lower.contains('sockethost') ||
        lower.contains('clientexception') ||
        lower.contains('handshake') ||
        lower.contains('connection')) {
      return 'Network error. Check your connection.';
    }
    return 'Something went wrong. Please try again.';
  }

  @override
  Widget build(BuildContext context) {
    final fieldError = _error != null && !_locked;
    return UnfocusOnTap(
      child: Scaffold(
        backgroundColor: AppColors.background,
        body: SafeArea(
          child: LayoutBuilder(
            builder: (context, box) => SingleChildScrollView(
              // Content top, footer pinned to the bottom; centred column
              // capped at 400 wide on tablets.
              padding: EdgeInsets.fromLTRB(
                math.max(24, (box.maxWidth - 400) / 2),
                40,
                math.max(24, (box.maxWidth - 400) / 2),
                16,
              ),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: box.maxHeight - 56),
                child: IntrinsicHeight(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Semantics(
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
                            child: Image.asset(
                              'assets/m.png',
                              fit: BoxFit.cover,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 24),
                      Text(
                        'Meteoric Admin',
                        style: AppText.display(
                          TextStyle(
                            color: AppColors.text,
                            fontSize: 30,
                            fontWeight: FontWeight.w600,
                            letterSpacing: -0.5,
                          ),
                          tabular: false,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Sign in to manage leads, proposals and invoices.',
                        style: authText(14.5, color: AppColors.textMuted),
                      ),
                      const SizedBox(height: 32),
                      AuthField(
                        label: 'Email',
                        icon: LucideIcons.mail,
                        controller: _email,
                        hint: 'you@withmeteoric.com',
                        enabled: !_loading,
                        error: fieldError,
                        keyboardType: TextInputType.emailAddress,
                        autofillHints: const [AutofillHints.email],
                        textInputAction: TextInputAction.next,
                      ),
                      const SizedBox(height: 16),
                      AuthField(
                        label: 'Password',
                        labelTrailing: GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: _loading
                              ? null
                              : () {
                                  Haptic.tap();
                                  Navigator.of(context).push(
                                    MaterialPageRoute(
                                      builder: (_) => ForgotPasswordScreen(
                                        email: _email.text.trim(),
                                      ),
                                    ),
                                  );
                                },
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 2),
                            child: Text(
                              'Forgot password?',
                              style: authText(
                                13,
                                color: AppColors.accent,
                                weight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                        icon: LucideIcons.lock,
                        controller: _password,
                        hint: 'Enter your password',
                        enabled: !_loading,
                        error: fieldError,
                        obscure: _obscure,
                        autofillHints: const [AutofillHints.password],
                        textInputAction: TextInputAction.done,
                        onSubmitted: (_) => _submit(),
                        trailing: Semantics(
                          button: true,
                          label: _obscure ? 'Show password' : 'Hide password',
                          child: IconButton(
                            icon: Icon(
                              _obscure ? LucideIcons.eye_off : LucideIcons.eye,
                              size: 19,
                              color: AppColors.textMuted,
                            ),
                            onPressed: () =>
                                setState(() => _obscure = !_obscure),
                          ),
                        ),
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 10),
                        Semantics(
                          liveRegion: true,
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Padding(
                                padding: const EdgeInsets.only(top: 1),
                                child: Icon(
                                  _locked
                                      ? LucideIcons.lock_keyhole
                                      : LucideIcons.circle_alert,
                                  size: 15,
                                  color: AppColors.red,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Expanded(
                                child: Text(
                                  _error!,
                                  style: authText(
                                    13,
                                    color: AppColors.red,
                                    weight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: 24),
                      SizedBox(
                        height: 52,
                        child: Semantics(
                          button: true,
                          label: _locked
                              ? 'Locked, try again shortly'
                              : 'Sign in',
                          child: Material(
                            color: _loading || _locked
                                ? AppColors.accent.withValues(alpha: 0.5)
                                : AppColors.accent,
                            borderRadius: AppRadius.lgAll,
                            child: InkWell(
                              borderRadius: AppRadius.lgAll,
                              onTap: _loading || _locked ? null : _submit,
                              child: Center(
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    if (_loading) ...[
                                      SizedBox(
                                        width: 16,
                                        height: 16,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: AppColors.onAccent,
                                        ),
                                      ),
                                      const SizedBox(width: 10),
                                    ],
                                    Text(
                                      _loading
                                          ? 'Signing in…'
                                          : _locked
                                          ? 'Locked — try again shortly'
                                          : 'Sign in',
                                      style: authText(
                                        15,
                                        color: AppColors.onAccent,
                                        weight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      const Spacer(),
                      const SizedBox(height: 32),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            LucideIcons.shield_check,
                            size: 14,
                            color: AppColors.textFaint,
                          ),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              'Protected area — authorized personnel only',
                              textAlign: TextAlign.center,
                              style: authText(12, color: AppColors.textFaint),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

TextStyle authText(double size, {required Color color, FontWeight? weight}) =>
    TextStyle(
      fontFamily: 'Satoshi',
      fontSize: size,
      color: color,
      fontWeight: weight ?? FontWeight.w500,
    );

/// Label above a filled input with a leading icon; red outline on [error].
/// Shared by the login and forgot-password screens.
class AuthField extends StatelessWidget {
  const AuthField({
    super.key,
    required this.label,
    required this.icon,
    required this.controller,
    required this.hint,
    required this.enabled,
    required this.error,
    this.obscure = false,
    this.keyboardType,
    this.autofillHints,
    this.textInputAction,
    this.onSubmitted,
    this.trailing,
    this.labelTrailing,
    this.autofocus = false,
  });

  final String label;
  final IconData icon;
  final TextEditingController controller;
  final String hint;
  final bool enabled;
  final bool error;
  final bool obscure;
  final TextInputType? keyboardType;
  final Iterable<String>? autofillHints;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onSubmitted;
  final Widget? trailing;
  final Widget? labelTrailing;
  final bool autofocus;

  @override
  Widget build(BuildContext context) {
    OutlineInputBorder border(Color c, [double w = 1]) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: c, width: w),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 2, bottom: 8),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  style: authText(
                    13,
                    color: AppColors.text,
                    weight: FontWeight.w700,
                  ),
                ),
              ),
              ?labelTrailing,
            ],
          ),
        ),
        TextField(
          controller: controller,
          autofocus: autofocus,
          enabled: enabled,
          obscureText: obscure,
          autocorrect: false,
          enableSuggestions: !obscure,
          keyboardType: keyboardType,
          autofillHints: autofillHints,
          textInputAction: textInputAction,
          onSubmitted: onSubmitted,
          style: authText(15, color: AppColors.text),
          decoration: InputDecoration(
            hintText: hint,
            hintStyle: authText(15, color: AppColors.textFaint),
            filled: true,
            fillColor: AppColors.card,
            prefixIcon: Icon(icon, size: 19, color: AppColors.textMuted),
            suffixIcon: trailing,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 16,
            ),
            enabledBorder: border(error ? AppColors.red : AppColors.border),
            disabledBorder: border(AppColors.borderSoft),
            focusedBorder: border(
              error ? AppColors.red : AppColors.accent,
              1.5,
            ),
            border: border(AppColors.border),
          ),
        ),
      ],
    );
  }
}

/// Shown after a successful sign-in so auth state settles before swapping to
/// the auth gate (session listeners update AuthService.isSignedIn; the gate
/// routes to onboarding vs home shell).
class _AuthSuccess extends StatefulWidget {
  const _AuthSuccess();

  @override
  State<_AuthSuccess> createState() => _AuthSuccessState();
}

class _AuthSuccessState extends State<_AuthSuccess> {
  @override
  void initState() {
    super.initState();
    Future<void>.delayed(const Duration(milliseconds: 400), () {
      if (mounted) {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const AuthGate()),
          (_) => false,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: const LoadingView(label: 'Signing in...'),
    );
  }
}
