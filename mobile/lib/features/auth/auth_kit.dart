import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';
import '../../shared/widgets/detail_kit.dart';
import '../../shared/widgets/form_kit.dart';

/// Frame of the signed-out pages: big title, a line under it, the fields, and
/// the button at the bottom, which rides above the keyboard.
class AuthPage extends StatelessWidget {
  const AuthPage({
    super.key,
    this.top,
    required this.title,
    required this.subtitle,
    this.children = const [],
    required this.button,
  });

  final Widget? top;
  final String title;
  final String subtitle;
  final List<Widget> children;
  final Widget button;

  @override
  Widget build(BuildContext context) => UnfocusOnTap(
    child: Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  // Short pages: build every field, so none is lost off screen.
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        ?top,
                        Rise(child: DetailTitle(title)),
                        const SizedBox(height: 14),
                        Rise(
                          at: 1,
                          child: Text(
                            subtitle,
                            style: TextStyle(
                              color: AppColors.textMuted,
                              fontSize: 16,
                              height: 1.4,
                            ),
                          ),
                        ),
                        const SizedBox(height: 30),
                        for (final c in children) Rise(at: 2, child: c),
                      ],
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 14),
                  child: button,
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

/// Fades up into place when it first appears; higher [at] starts later.
class Rise extends StatelessWidget {
  const Rise({super.key, this.at = 0, required this.child});

  final int at;
  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: AppMotion.reduce(context) ? 1 : 0, end: 1),
    duration: const Duration(milliseconds: 900),
    curve: Interval(at * 0.1, 0.8 + at * 0.1, curve: AppMotion.out),
    builder: (context, t, child) => Opacity(
      opacity: t.clamp(0, 1),
      child: Transform.translate(offset: Offset(0, 18 * (1 - t)), child: child),
    ),
    child: child,
  );
}

/// Underlined field with its label above; the line turns red on [error].
class AuthField extends StatelessWidget {
  const AuthField({
    super.key,
    required this.label,
    required this.controller,
    required this.hint,
    required this.enabled,
    this.error = false,
    this.obscure = false,
    this.keyboardType,
    this.autofillHints,
    this.textInputAction,
    this.onChanged,
    this.onSubmitted,
    this.onToggleObscure,
    this.autofocus = false,
  });

  final String label;
  final TextEditingController controller;
  final String hint;
  final bool enabled;
  final bool error;
  final bool obscure;
  final TextInputType? keyboardType;
  final Iterable<String>? autofillHints;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;

  /// Adds the eye button that shows or hides a password.
  final VoidCallback? onToggleObscure;
  final bool autofocus;

  @override
  Widget build(BuildContext context) {
    final red = error
        ? UnderlineInputBorder(borderSide: BorderSide(color: AppColors.red))
        : null;
    return LabeledField(
      label: label,
      child: TextField(
        controller: controller,
        autofocus: autofocus,
        enabled: enabled,
        obscureText: obscure,
        autocorrect: false,
        enableSuggestions: !obscure,
        keyboardType: keyboardType,
        autofillHints: autofillHints,
        textInputAction: textInputAction,
        onChanged: onChanged,
        onSubmitted: onSubmitted,
        style: TextStyle(color: AppColors.text, fontSize: 17),
        decoration: InputDecoration(
          hintText: hint,
          enabledBorder: red,
          focusedBorder: red,
          suffixIcon: onToggleObscure == null
              ? null
              : IconButton(
                  tooltip: obscure ? 'Show password' : 'Hide password',
                  icon: Icon(
                    obscure ? LucideIcons.eye : LucideIcons.eye_off,
                    size: 20,
                    color: AppColors.textMuted,
                  ),
                  onPressed: onToggleObscure,
                ),
        ),
      ),
    );
  }
}

/// Error line under the fields; opens softly and is read out.
class AuthError extends StatelessWidget {
  const AuthError(this.text, {super.key});

  final String? text;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: AnimatedSize(
      duration: AppMotion.reduce(context) ? Duration.zero : AppMotion.pop,
      curve: AppMotion.out,
      alignment: Alignment.topCenter,
      child: text == null
          ? const SizedBox(width: double.infinity)
          : Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Icon(
                      LucideIcons.circle_alert,
                      size: 16,
                      color: AppColors.red,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      text!,
                      style: TextStyle(
                        color: AppColors.red,
                        fontSize: 14,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            ),
    ),
  );
}

/// A password rule that ticks green once it is met.
class PasswordRule extends StatelessWidget {
  const PasswordRule(this.text, this.ok, {super.key});

  final String text;
  final bool ok;

  @override
  Widget build(BuildContext context) {
    final color = ok ? AppColors.emerald : AppColors.textMuted;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        children: [
          AnimatedSwitcher(
            duration: AppMotion.slow,
            transitionBuilder: (child, a) =>
                ScaleTransition(scale: a, child: child),
            child: Icon(
              ok ? LucideIcons.circle_check : LucideIcons.circle,
              key: ValueKey(ok),
              size: 16,
              color: color,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(text, style: TextStyle(color: color, fontSize: 14)),
          ),
        ],
      ),
    );
  }
}
