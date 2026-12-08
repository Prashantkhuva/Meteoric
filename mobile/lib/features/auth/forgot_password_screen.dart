import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../shared/widgets/otp_boxes.dart';
import '../../main.dart';
import 'login_screen.dart';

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
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const AuthGate()),
      (_) => false,
    );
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

    return UnfocusOnTap(
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: AppBar(
          backgroundColor: AppColors.background,
          leading: _step == _Step.done
              ? const SizedBox.shrink()
              : IconButton(
                  tooltip: 'Back',
                  icon: Icon(LucideIcons.arrow_left, color: AppColors.text),
                  onPressed: _loading
                      ? null
                      : () => _step == _Step.code
                            ? setState(() {
                                _step = _Step.email;
                                _error = null;
                              })
                            : Navigator.of(context).pop(),
                ),
        ),
        body: SafeArea(
          top: false,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
            children: [
              Align(
                alignment: Alignment.centerLeft,
                child: Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    color: _step == _Step.done
                        ? AppColors.successTint
                        : AppColors.tint,
                    borderRadius: AppRadius.lgAll,
                  ),
                  child: Icon(
                    switch (_step) {
                      _Step.email => LucideIcons.key_round,
                      _Step.code => LucideIcons.mail_check,
                      _Step.done => LucideIcons.circle_check,
                    },
                    size: 24,
                    color: _step == _Step.done
                        ? AppColors.emerald
                        : AppColors.accent,
                  ),
                ),
              ),
              const SizedBox(height: 20),
              Text(
                title,
                style: AppText.display(
                  TextStyle(
                    color: AppColors.text,
                    fontSize: 28,
                    fontWeight: FontWeight.w600,
                    letterSpacing: -0.4,
                  ),
                  tabular: false,
                ),
              ),
              const SizedBox(height: 6),
              Text(subtitle, style: authText(14.5, color: AppColors.textMuted)),
              const SizedBox(height: 28),
              ..._body(),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _body() {
    switch (_step) {
      case _Step.email:
        return [
          AuthField(
            label: 'Email',
            icon: LucideIcons.mail,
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
          ..._errorLine(),
          const SizedBox(height: 24),
          _PrimaryButton(
            label: 'Send code',
            loadingLabel: 'Sending…',
            loading: _loading,
            onTap: _sendCode,
          ),
        ];
      case _Step.code:
        return [
          Padding(
            padding: const EdgeInsets.only(left: 2, bottom: 8),
            child: Text(
              'Code',
              style: authText(
                13,
                color: AppColors.text,
                weight: FontWeight.w700,
              ),
            ),
          ),
          OtpBoxes(controller: _code, enabled: !_loading),
          const SizedBox(height: 16),
          AuthField(
            label: 'New password',
            icon: LucideIcons.lock,
            controller: _password,
            hint: 'At least 6 characters',
            enabled: !_loading,
            error: false,
            obscure: _obscure,
            autofillHints: const [AutofillHints.newPassword],
            textInputAction: TextInputAction.next,
            trailing: IconButton(
              tooltip: _obscure ? 'Show password' : 'Hide password',
              icon: Icon(
                _obscure ? LucideIcons.eye_off : LucideIcons.eye,
                size: 19,
                color: AppColors.textMuted,
              ),
              onPressed: () => setState(() => _obscure = !_obscure),
            ),
          ),
          const SizedBox(height: 16),
          AuthField(
            label: 'Confirm password',
            icon: LucideIcons.lock,
            controller: _confirm,
            hint: 'Type it again',
            enabled: !_loading,
            error: false,
            obscure: _obscure,
            autofillHints: const [AutofillHints.newPassword],
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _reset(),
          ),
          const SizedBox(height: 12),
          _Rule('Min. 6 characters', _longEnough),
          const SizedBox(height: 4),
          _Rule('Passwords match', _matches),
          ..._errorLine(),
          const SizedBox(height: 24),
          _PrimaryButton(
            label: 'Set new password',
            loadingLabel: 'Saving…',
            loading: _loading,
            onTap: _reset,
          ),
          const SizedBox(height: 12),
          Center(
            child: TextButton(
              onPressed: _loading ? null : _sendCode,
              child: Text(
                'Send a new code',
                style: authText(
                  13.5,
                  color: AppColors.accent,
                  weight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ];
      case _Step.done:
        return [
          _PrimaryButton(
            label: 'Continue to app',
            loadingLabel: '',
            loading: false,
            onTap: _enterApp,
          ),
        ];
    }
  }

  List<Widget> _errorLine() => [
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
                LucideIcons.circle_alert,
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
  ];
}

class _Rule extends StatelessWidget {
  const _Rule(this.text, this.ok);

  final String text;
  final bool ok;

  @override
  Widget build(BuildContext context) {
    final color = ok ? AppColors.emerald : AppColors.textFaint;
    return Row(
      children: [
        Icon(
          ok ? LucideIcons.circle_check : LucideIcons.circle,
          size: 15,
          color: color,
        ),
        const SizedBox(width: 6),
        Text(
          text,
          style: authText(13, color: color, weight: FontWeight.w600),
        ),
      ],
    );
  }
}

class _PrimaryButton extends StatelessWidget {
  const _PrimaryButton({
    required this.label,
    required this.loadingLabel,
    required this.loading,
    required this.onTap,
  });

  final String label;
  final String loadingLabel;
  final bool loading;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 52,
      child: Material(
        color: loading
            ? AppColors.accent.withValues(alpha: 0.5)
            : AppColors.accent,
        borderRadius: AppRadius.lgAll,
        child: InkWell(
          borderRadius: AppRadius.lgAll,
          onTap: loading
              ? null
              : () {
                  Haptic.tap();
                  onTap();
                },
          child: Center(
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (loading) ...[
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
                  loading ? loadingLabel : label,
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
    );
  }
}
