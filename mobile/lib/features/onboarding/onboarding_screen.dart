import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../home/home_shell.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _pageController = PageController();
  final _nameController = TextEditingController(
    text:
        AuthService.user?.userMetadata?['full_name'] ??
        AuthService.user?.userMetadata?['name'] ??
        '',
  );
  final _newPassword = TextEditingController();
  final _confirmPassword = TextEditingController();
  bool _obscurePassword = true;
  int _step = 0;
  bool _saving = false;

  @override
  void dispose() {
    _pageController.dispose();
    _nameController.dispose();
    _newPassword.dispose();
    _confirmPassword.dispose();
    super.dispose();
  }

  void _next() {
    if (_step < 2) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  void _prev() {
    if (_step > 0) {
      _pageController.previousPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  Future<void> _saveName() async {
    final name = _nameController.text.trim();
    if (name.isEmpty) {
      Toast.error(context, 'Name cannot be empty');
      return;
    }
    setState(() => _saving = true);
    try {
      await AuthService.instance.auth.updateUser(
        UserAttributes(data: {'full_name': name}),
      );
      _next();
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _savePassword() async {
    final pw = _newPassword.text;
    final confirm = _confirmPassword.text;
    if (pw.length < 6) {
      Toast.error(context, 'Password must be at least 6 characters');
      return;
    }
    if (pw != confirm) {
      Toast.error(context, 'Passwords do not match');
      return;
    }
    setState(() => _saving = true);
    try {
      await AuthService.instance.auth.updateUser(UserAttributes(password: pw));
      _newPassword.clear();
      _confirmPassword.clear();
      _next();
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _complete() async {
    setState(() => _saving = true);
    try {
      await ApiClient.instance.onboardComplete();
      // Update local metadata so the gate doesn't re-trigger
      await AuthService.instance.auth.updateUser(
        UserAttributes(data: {'onboarding_completed': true}),
      );
      if (mounted) {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const HomeShell()),
          (_) => false,
        );
      }
    } catch (err) {
      if (mounted) Toast.error(context, err.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final String displayName =
        AuthService.user?.userMetadata?['full_name'] ??
        AuthService.user?.userMetadata?['name'] ??
        _nameController.text.trim();

    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 16, 24, 0),
              child: Semantics(
                label: 'Step ${_step + 1} of 3',
                child: Row(
                  children: List.generate(3, (i) {
                    return Expanded(
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 250),
                        height: 4,
                        margin: EdgeInsets.only(right: i < 2 ? 6 : 0),
                        decoration: BoxDecoration(
                          color: i <= _step
                              ? AppColors.accent
                              : AppColors.border,
                          borderRadius: AppRadius.pillAll,
                        ),
                      ),
                    );
                  }),
                ),
              ),
            ),
            Expanded(
              child: PageView(
                controller: _pageController,
                physics: const NeverScrollableScrollPhysics(),
                onPageChanged: (i) => setState(() => _step = i),
                children: [
                  _buildNameStep(),
                  _buildPasswordStep(),
                  _buildDoneStep(displayName),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  // ── Shared pieces ───────────────────────────────────────────────

  Widget _stepPage({
    required int step,
    required String title,
    String? lead,
    required List<Widget> children,
    required Widget actions,
  }) {
    return LayoutBuilder(
      builder: (context, box) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 32, 24, 16),
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: box.maxHeight - 48),
          child: IntrinsicHeight(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Step $step of 3',
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    fontFamily: 'Satoshi',
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  title,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 28,
                    height: 1.15,
                    fontWeight: FontWeight.w600,
                    fontFamily: 'Clash Display',
                  ),
                ),
                if (lead != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    lead,
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 15,
                      height: 1.45,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                ],
                const SizedBox(height: 24),
                ...children,
                const Spacer(),
                const SizedBox(height: 24),
                actions,
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _primary(String label, VoidCallback? onPressed, {IconData? icon}) {
    return SizedBox(
      height: 52,
      child: FilledButton(
        onPressed: _saving ? null : onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.accent,
          foregroundColor: AppColors.onAccent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          textStyle: const TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w700,
            fontFamily: 'Satoshi',
          ),
        ),
        child: _saving
            ? SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppColors.onAccent,
                ),
              )
            : Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(label),
                  if (icon != null) ...[
                    const SizedBox(width: 8),
                    Icon(icon, size: 18),
                  ],
                ],
              ),
      ),
    );
  }

  Widget _withBack(Widget primary) {
    return Row(
      children: [
        SizedBox(
          width: 104,
          height: 52,
          child: OutlinedButton(
            onPressed: _saving ? null : _prev,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.text,
              side: BorderSide(color: AppColors.border),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
              textStyle: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                fontFamily: 'Satoshi',
              ),
            ),
            child: const Text('Back'),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(child: primary),
      ],
    );
  }

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.fromLTRB(2, 0, 2, 8),
    child: Text(
      text,
      style: TextStyle(
        color: AppColors.text,
        fontSize: 14,
        fontWeight: FontWeight.w600,
        fontFamily: 'Satoshi',
      ),
    ),
  );

  Widget _check(bool ok, String text) => Padding(
    padding: const EdgeInsets.only(top: 6),
    child: Row(
      children: [
        Icon(
          ok ? LucideIcons.circle_check : LucideIcons.circle,
          size: 15,
          color: ok ? AppColors.emerald : AppColors.textFaint,
        ),
        const SizedBox(width: 6),
        Text(
          text,
          style: TextStyle(
            color: ok ? AppColors.emerald : AppColors.textMuted,
            fontSize: 13,
            fontFamily: 'Satoshi',
          ),
        ),
      ],
    ),
  );

  // ── Step 1: Name ────────────────────────────────────────────────

  Widget _buildNameStep() {
    return _stepPage(
      step: 1,
      title: 'What should we call you?',
      lead: 'This is how your name appears to the team.',
      children: [
        _label('Your name'),
        TextField(
          controller: _nameController,
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.done,
          onSubmitted: (_) => _saving ? null : _saveName(),
          decoration: const InputDecoration(hintText: 'Full name'),
        ),
      ],
      actions: _primary('Continue', _saveName),
    );
  }

  // ── Step 2: Password ────────────────────────────────────────────

  Widget _buildPasswordStep() {
    final pw = _newPassword.text;
    final confirm = _confirmPassword.text;
    Widget eye() => IconButton(
      tooltip: _obscurePassword ? 'Show password' : 'Hide password',
      icon: Icon(
        _obscurePassword ? LucideIcons.eye : LucideIcons.eye_off,
        size: 18,
      ),
      onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
    );
    return _stepPage(
      step: 2,
      title: 'Set a new password',
      lead: 'This is your first sign-in. Pick a password only you know.',
      children: [
        _label('New password'),
        TextField(
          controller: _newPassword,
          obscureText: _obscurePassword,
          textInputAction: TextInputAction.next,
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(
            hintText: 'Min. 6 characters',
            prefixIcon: const Icon(LucideIcons.lock, size: 18),
            suffixIcon: eye(),
          ),
        ),
        const SizedBox(height: 16),
        _label('Confirm password'),
        TextField(
          controller: _confirmPassword,
          obscureText: _obscurePassword,
          textInputAction: TextInputAction.done,
          onChanged: (_) => setState(() {}),
          onSubmitted: (_) => _saving ? null : _savePassword(),
          decoration: InputDecoration(
            hintText: 'Re-enter your password',
            prefixIcon: const Icon(LucideIcons.lock, size: 18),
            suffixIcon: eye(),
            errorText: confirm.isNotEmpty && pw != confirm
                ? 'Passwords do not match'
                : null,
          ),
        ),
        const SizedBox(height: 8),
        _check(pw.length >= 6, 'Min. 6 characters'),
        _check(pw.isNotEmpty && pw == confirm, 'Passwords match'),
      ],
      actions: _withBack(_primary('Continue', _savePassword)),
    );
  }

  // ── Step 3: Done ────────────────────────────────────────────────

  Widget _buildDoneStep(String name) {
    final first = name.trim().split(RegExp(r'\s+')).first;
    return LayoutBuilder(
      builder: (context, box) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 32, 24, 16),
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: box.maxHeight - 48),
          child: IntrinsicHeight(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Spacer(),
                Center(
                  child: Container(
                    width: 72,
                    height: 72,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: AppColors.successTint,
                      borderRadius: BorderRadius.circular(24),
                    ),
                    child: Icon(
                      LucideIcons.party_popper,
                      size: 32,
                      color: AppColors.emerald,
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Text(
                  first.isEmpty ? "You're all set" : "You're all set, $first",
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 28,
                    height: 1.15,
                    fontWeight: FontWeight.w600,
                    fontFamily: 'Clash Display',
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Your account is ready. Welcome to the team!',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 15,
                    height: 1.45,
                    fontFamily: 'Satoshi',
                  ),
                ),
                const Spacer(),
                const SizedBox(height: 24),
                _primary('Enter app', _complete, icon: LucideIcons.arrow_right),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
