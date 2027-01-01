import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../auth/auth_kit.dart';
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
      _pageController.nextPage(duration: AppMotion.push, curve: AppMotion.out);
    }
  }

  void _prev() {
    if (_step > 0) {
      _pageController.previousPage(
        duration: AppMotion.push,
        curve: AppMotion.out,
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
          AppMotion.page<void>(const HomeShell()),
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
      // Each step is an AuthPage and makes its own room for the keyboard.
      resizeToAvoidBottomInset: false,
      body: Column(
        children: [
          SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
              child: StepMeter(done: _step + 1, total: 3),
            ),
          ),
          Expanded(
            child: MediaQuery.removePadding(
              context: context,
              removeTop: true,
              child: PageView(
                controller: _pageController,
                physics: const NeverScrollableScrollPhysics(),
                onPageChanged: (i) => setState(() => _step = i),
                children: [
                  _nameStep(),
                  _passwordStep(),
                  _doneStep(displayName),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _nameStep() => AuthPage(
    top: const SizedBox(height: 44),
    title: 'What should we call you?',
    subtitle: 'This is how your name appears to the team.',
    button: AccentButton(
      busy: _saving,
      onPressed: _saveName,
      child: const Text('Continue'),
    ),
    children: [
      LabeledTextField(
        controller: _nameController,
        label: 'Your name',
        hint: 'Full name',
        textInputAction: TextInputAction.done,
      ),
    ],
  );

  Widget _passwordStep() {
    final pw = _newPassword.text;
    final confirm = _confirmPassword.text;
    void toggle() => setState(() => _obscurePassword = !_obscurePassword);
    return AuthPage(
      top: const SizedBox(height: 44),
      title: 'Set a new password',
      subtitle: 'This is your first sign-in. Pick a password only you know.',
      button: Row(
        children: [
          Expanded(
            child: GhostButton(
              onPressed: _saving ? null : _prev,
              child: const Text('Back'),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            flex: 2,
            child: AccentButton(
              busy: _saving,
              onPressed: _savePassword,
              child: const Text('Continue'),
            ),
          ),
        ],
      ),
      children: [
        AuthField(
          label: 'New password',
          controller: _newPassword,
          hint: 'At least 6 characters',
          enabled: !_saving,
          obscure: _obscurePassword,
          textInputAction: TextInputAction.next,
          onChanged: (_) => setState(() {}),
          onToggleObscure: toggle,
        ),
        AuthField(
          label: 'Confirm password',
          controller: _confirmPassword,
          hint: 'Type it again',
          enabled: !_saving,
          error: confirm.isNotEmpty && pw != confirm,
          obscure: _obscurePassword,
          textInputAction: TextInputAction.done,
          onChanged: (_) => setState(() {}),
          onSubmitted: (_) => _savePassword(),
        ),
        PasswordRule('At least 6 characters', pw.length >= 6),
        PasswordRule('Passwords match', pw.isNotEmpty && pw == confirm),
      ],
    );
  }

  Widget _doneStep(String name) {
    final first = name.trim().split(RegExp(r'\s+')).first;
    return AuthPage(
      top: const Padding(
        padding: EdgeInsets.only(top: 90, bottom: 30),
        child: Align(
          alignment: Alignment.centerLeft,
          child: DomeIcon(LucideIcons.check),
        ),
      ),
      title: first.isEmpty ? "You're all set" : "You're all set, $first",
      subtitle: 'Your account is ready. Welcome to the team.',
      button: AccentButton(
        busy: _saving,
        onPressed: _complete,
        child: const Text('Open the app'),
      ),
    );
  }
}
