import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/otp_boxes.dart';
import '../../main.dart';
import 'auth_kit.dart';

/// Self-service password reset, fully in-app:
/// 1. email → Supabase sends a recovery email with a one-time code
/// 2. code + new password → verifyOTP(recovery) signs in, updateUser sets it
/// 3. done → into the app.
///
/// Needs the Supabase "Reset Password" email template to include
/// `{{ .Token }}` (the code); the default template only has a link.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key, this.email = '', this.auth});

  final String email;

  /// Injected in tests; defaults to the app's Supabase client.
  final GoTrueClient? auth;

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

enum _Step { email, code, done }

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  late final _email = TextEditingController(text: widget.email);
  final _code = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  _Step _step = _Step.email;
  bool _loading = false;
  bool _obscure = true;
  String? _error;

  GoTrueClient get _auth => widget.auth ?? AuthService.instance.auth;

  @override
  void initState() {
    super.initState();
    // Live password-rule checks.
    _password.addListener(_rebuild);
    _confirm.addListener(_rebuild);
  }

  void _rebuild() => setState(() {});

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  static final _emailRe = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

  bool get _longEnough => _password.text.length >= 6;
  bool get _matches =>
      _password.text.isNotEmpty && _password.text == _confirm.text;

  Future<void> _run(Future<void> Function() task) async {
    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await task();
    } on AuthException catch (e) {
      if (mounted) setState(() => _error = _friendly(e.message));
    } catch (e) {
      if (mounted) setState(() => _error = _friendly(e.toString()));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  static String _friendly(String raw) {
    final l = raw.toLowerCase();
    if (l.contains('expired') || l.contains('invalid') || l.contains('otp')) {
      return 'That code is wrong or has expired. Check it or send a new one.';
    }
    if (l.contains('rate') || l.contains('429') || l.contains('seconds')) {
      return 'Too many requests. Wait a minute and try again.';
    }
    if (l.contains('same') && l.contains('password')) {
      return 'Choose a password different from your old one.';
    }
    if (l.contains('network') ||
        l.contains('socket') ||
        l.contains('clientexception') ||
        l.contains('connection')) {
      return 'Network error. Check your connection.';
    }
    return 'Something went wrong. Please try again.';
  }

  Future<void> _sendCode() async {
    final email = _email.text.trim();
    if (!_emailRe.hasMatch(email)) {
      setState(() => _error = 'Enter a valid email address.');
      return;
    }
    await _run(() async {
      await _auth.resetPasswordForEmail(email);
      // Same message whether or not the account exists — no account probing.
      if (mounted) setState(() => _step = _Step.code);
    });
  }

  Future<void> _reset() async {
    final code = _code.text.trim();
    if (!RegExp(r'^\d{6,8}$').hasMatch(code)) {
      setState(() => _error = 'Enter the code from the email.');
      return;
    }
    if (!_longEnough || !_matches) {
      setState(() => _error = 'Check the password rules below.');
      return;
    }
    await _run(() async {
      await _auth.verifyOTP(
        email: _email.text.trim(),
        token: code,
        type: OtpType.recovery,
      );
      await _auth.updateUser(UserAttributes(password: _password.text));
      if (mounted) setState(() => _step = _Step.done);
    });
  }

  void _enterApp() {
    Navigator.of(
      context,
    ).pushAndRemoveUntil(AppMotion.page<void>(const AuthGate()), (_) => false);
  }

  @override
  Widget build(BuildContext context) {
    final (title, subtitle) = switch (_step) {
      _Step.email => (
        'Reset password',
        'Enter your account email. We will send you a code to set a new password.',
      ),
      _Step.code => (
        'Check your email',
        'We sent a code to ${_email.text.trim()} if an account exists for it.',
      ),
      _Step.done => (
        'Password updated',
        'Your new password is set and you are signed in.',
      ),
    };

    final done = _step == _Step.done;
    return AnimatedSwitcher(
      duration: AppMotion.pop,
      child: AuthPage(
        key: ValueKey(_step),
        top: Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: done
              ? const Padding(
                  padding: EdgeInsets.only(top: 44, bottom: 16),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: DomeIcon(LucideIcons.check),
                  ),
                )
              : Align(
                  alignment: Alignment.centerLeft,
                  child: PageBack(onPressed: _loading ? () {} : _back),
                ),
        ),
        title: title,
        subtitle: subtitle,
        button: switch (_step) {
          _Step.email => AccentButton(
            busy: _loading,
            onPressed: _sendCode,
            child: const Text('Send code'),
          ),
          _Step.code => AccentButton(
            busy: _loading,
            onPressed: _reset,
            child: const Text('Set new password'),
          ),
          _Step.done => AccentButton(
            onPressed: _enterApp,
            child: const Text('Continue to app'),
          ),
        },
        children: _fields(),
      ),
    );
  }

  void _back() => _step == _Step.code
      ? setState(() {
          _step = _Step.email;
          _error = null;
        })
      : Navigator.of(context).pop();

  void _toggleObscure() => setState(() => _obscure = !_obscure);

  List<Widget> _fields() => switch (_step) {
    _Step.email => [
      AuthField(
        label: 'Email',
        controller: _email,
        hint: 'you@withmeteoric.com',
        enabled: !_loading,
        error: _error != null,
        autofocus: _email.text.isEmpty,
        keyboardType: TextInputType.emailAddress,
        autofillHints: const [AutofillHints.email],
        textInputAction: TextInputAction.send,
        onSubmitted: (_) => _sendCode(),
      ),
      AuthError(_error),
    ],
    _Step.code => [
      LabeledField(
        label: 'Code',
        child: Padding(
          padding: const EdgeInsets.only(top: 8),
          child: OtpBoxes(controller: _code, enabled: !_loading),
        ),
      ),
      AuthField(
        label: 'New password',
        controller: _password,
        hint: 'At least 6 characters',
        enabled: !_loading,
        obscure: _obscure,
        autofillHints: const [AutofillHints.newPassword],
        textInputAction: TextInputAction.next,
        onToggleObscure: _toggleObscure,
      ),
      AuthField(
        label: 'Confirm password',
        controller: _confirm,
        hint: 'Type it again',
        enabled: !_loading,
        obscure: _obscure,
        autofillHints: const [AutofillHints.newPassword],
        textInputAction: TextInputAction.done,
        onSubmitted: (_) => _reset(),
      ),
      PasswordRule('At least 6 characters', _longEnough),
      PasswordRule('Passwords match', _matches),
      const SizedBox(height: 4),
      AuthError(_error),
      Align(
        alignment: Alignment.centerLeft,
        child: TextButton(
          style: TextButton.styleFrom(
            padding: EdgeInsets.zero,
            foregroundColor: AppColors.textMuted,
          ),
          onPressed: _loading ? null : _sendCode,
          child: const Text('Send a new code'),
        ),
      ),
    ],
    _Step.done => const [],
  };
}
