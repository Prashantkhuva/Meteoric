import 'package:flutter/material.dart';

import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../main.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/brand_logo.dart';
import 'auth_kit.dart';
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
        Navigator.of(context)
            .pushReplacement(AppMotion.page<void>(const _AuthSuccess()));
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

  void _toggleObscure() => setState(() => _obscure = !_obscure);

  @override
  Widget build(BuildContext context) {
    final fieldError = _error != null && !_locked;
    return AuthPage(
      top: AnimatedPadding(
        duration: AppMotion.pop,
        curve: AppMotion.out,
        // Less air above the logo while the keyboard is open.
        padding: MediaQuery.viewInsetsOf(context).bottom > 0
            ? const EdgeInsets.only(top: 8, bottom: 14)
            : const EdgeInsets.only(top: 56, bottom: 30),
        child: Align(
          alignment: Alignment.centerLeft,
          child: Semantics(
            label: 'Meteoric logo',
            // The mark is drawn with a margin; line its edge up with the text.
            child: Transform.translate(
              offset: const Offset(-5, 0),
              child: const CrestMark(size: 58),
            ),
          ),
        ),
      ),
      title: 'Sign in to\nMeteoric',
      subtitle: 'Leads, proposals and invoices in one place.',
      button: AccentButton(
        busy: _loading,
        onPressed: _locked ? null : _submit,
        child: Text(_locked ? 'Locked — try again shortly' : 'Sign in'),
      ),
      children: [
        AutofillGroup(
          child: Column(
            children: [
              AuthField(
                label: 'Email',
                controller: _email,
                hint: 'you@withmeteoric.com',
                enabled: !_loading,
                error: fieldError,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                textInputAction: TextInputAction.next,
              ),
              AuthField(
                label: 'Password',
                controller: _password,
                hint: 'Enter your password',
                enabled: !_loading,
                error: fieldError,
                obscure: _obscure,
                autofillHints: const [AutofillHints.password],
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _submit(),
                onToggleObscure: _toggleObscure,
              ),
            ],
          ),
        ),
        AuthError(_error),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            style: TextButton.styleFrom(
              padding: EdgeInsets.zero,
              foregroundColor: AppColors.textMuted,
            ),
            onPressed: _loading
                ? null
                : () {
                    Haptic.tap();
                    Navigator.of(context).push(
                      AppMotion.page<void>(
                        ForgotPasswordScreen(email: _email.text.trim()),
                      ),
                    );
                  },
            child: const Text('Forgot password?'),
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
          AppMotion.page<void>(const AuthGate()),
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
