import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/app_version.dart';
import '../../core/biometric_service.dart';
import '../../core/device_info.dart';
import '../../core/pin_lock_service.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../core/update_state.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/filter_bar.dart' show SheetGrabber;
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/pin_pad.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

String _roleLabel(String role) =>
    role.isEmpty ? '' : role[0].toUpperCase() + role.substring(1);

String _cleanAuthError(Object err) {
  final msg = err.toString().replaceFirst('AuthException: ', '');
  return msg.length > 120 ? '${msg.substring(0, 120)}…' : msg;
}

class _SettingsScreenState extends State<SettingsScreen> {
  bool _busy = false;
  String _role = '';
  int? _runtimePatch; // null until the Shorebird engine answers
  bool _biometricEnabled = false;
  bool _biometricAvailable = false;
  bool _pinEnabled = false;

  @override
  void initState() {
    super.initState();
    _loadRole();
    _loadBiometric();
    _loadPin();
    UpdateState.instance.addListener(_onUpdateState);
    _loadRuntimePatch();
  }

  Future<void> _loadRuntimePatch() async {
    final p = await AppVersion.runtimePatch;
    if (mounted) setState(() => _runtimePatch = p);
  }

  @override
  void dispose() {
    UpdateState.instance.removeListener(_onUpdateState);
    super.dispose();
  }

  void _onUpdateState() {
    if (mounted) setState(() {});
  }

  Future<void> _loadRole() async {
    final data = await AuthService.myRole;
    if (!mounted) return;
    setState(() => _role = data?['role'] ?? '');
  }

  Future<void> _loadBiometric() async {
    try {
      final avail = await BiometricService.isAvailable;
      final enabled = await BiometricService.isEnabled;
      if (!mounted) return;
      setState(() {
        _biometricAvailable = avail;
        _biometricEnabled = enabled;
      });
    } catch (e) {
      debugPrint('[Settings] _loadBiometric error: $e');
    }
  }

  Future<void> _loadPin() async {
    try {
      final set = await PinLockService.isSet();
      if (mounted) setState(() => _pinEnabled = set);
    } catch (e) {
      debugPrint('[Settings] _loadPin error: $e');
    }
  }

  Future<void> _togglePin(bool value) async {
    if (value) {
      final ok = await _showPinSetup();
      if (mounted) {
        setState(() => _pinEnabled = ok);
        if (!ok) _snack('PIN setup cancelled', error: true);
      }
      return;
    }
    Haptic.tap();
    final ok = await showConfirmDialog(
      context,
      title: 'Turn off PIN lock?',
      message: 'The app opens without a PIN or biometrics again.',
      confirmLabel: 'Turn off',
      destructive: true,
      icon: LucideIcons.lock_keyhole_open,
    );
    if (ok && mounted) {
      await PinLockService.clear();
      setState(() => _pinEnabled = false);
      _snack('PIN lock turned off');
    }
  }

  /// 2-step sheet: enter new PIN, then confirm. Returns true on success.
  Future<bool> _showPinSetup() async {
    Haptic.tap();
    final result = await showAppSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _PinSetupSheet(),
    );
    return result ?? false;
  }

  Future<void> _toggleBiometric(bool value) async {
    Haptic.tap();
    setState(() => _busy = true);
    try {
      final result = await BiometricService.toggle();
      if (mounted) {
        setState(() => _biometricEnabled = result);
        if (result != value) {
          _snack(
            value
                ? 'Biometric check failed. Try again.'
                : 'Could not turn off biometric lock',
            error: true,
          );
        }
      }
    } catch (e) {
      debugPrint('[Settings] _toggleBiometric error: $e');
      if (mounted) _snack('Biometric error: $e', error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _snack(String msg, {bool error = false}) =>
      error ? Toast.error(context, msg) : Toast.success(context, msg);

  Future<void> _checkUpdates() async {
    final state = UpdateState.instance;
    await state.checkAll();
    await _loadRuntimePatch();
    if (!mounted) return;
    final found =
        state.update != null ||
        state.shorebirdUpdateAvailable ||
        state.shorebirdRestartReady;
    if (!found && state.error == null && state.shorebirdError == null) {
      Toast.info(context, "You're on the latest version");
    }
  }

  Future<void> _openPage(Widget page) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(fullscreenDialog: true, builder: (_) => page),
    );
    if (changed == true && mounted) setState(() {});
  }

  Future<void> _signOut() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Sign out?',
      message: 'You will need your email and password to sign in again.',
      confirmLabel: 'Sign out',
      destructive: true,
      icon: LucideIcons.log_out,
    );
    if (!ok) return;

    setState(() => _busy = true);
    try {
      await AuthService.signOut();
      if (mounted) {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const _SignedOut()),
          (_) => false,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = AuthService.user;
    final email = user?.email ?? '';
    final String displayName =
        user?.userMetadata?['full_name'] ??
        user?.userMetadata?['name'] ??
        email.split('@').first;

    return AppScaffold(
      title: 'Settings',
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          _profileCard(displayName, email),
          const SectionHead('Security'),
          ListGroup(
            children: [
              if (_biometricAvailable)
                _toggle(
                  icon: LucideIcons.fingerprint_pattern,
                  title: 'Biometric lock',
                  subtitle: 'Fingerprint or face to open the app',
                  value: _biometricEnabled,
                  onChanged: _busy ? null : _toggleBiometric,
                ),
              _toggle(
                icon: LucideIcons.lock_keyhole,
                title: 'PIN lock',
                subtitle: '4-digit PIN to open the app',
                value: _pinEnabled,
                onChanged: _busy ? null : _togglePin,
              ),
              ListRow(
                title: 'Change password',
                leading: const IconTile(LucideIcons.key_round),
                chevron: true,
                onTap: () => _openPage(const _ChangePasswordPage()),
              ),
            ],
          ),
          const SectionHead('App'),
          _updatesGroup(),
          const SizedBox(height: 28),
          SizedBox(
            height: 50,
            child: OutlinedButton.icon(
              onPressed: _busy ? null : _signOut,
              icon: const Icon(LucideIcons.log_out, size: 18),
              label: const Text('Sign out'),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.red,
                side: BorderSide(color: AppColors.red.withValues(alpha: 0.3)),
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
          ),
        ],
      ),
    );
  }

  Widget _profileCard(String name, String email) {
    return Material(
      color: AppColors.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: AppColors.border),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 10, 16),
        child: Row(
          children: [
            Avatar(name, size: 52),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 20,
                      fontWeight: FontWeight.w600,
                      fontFamily: 'Clash Display',
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    _role.isNotEmpty ? _roleLabel(_role) : email,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 13,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                ],
              ),
            ),
            TextButton(
              onPressed: () => _openPage(_EditProfilePage(role: _role)),
              child: const Text('Edit'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _toggle({
    required IconData icon,
    required String title,
    required String subtitle,
    required bool value,
    required ValueChanged<bool>? onChanged,
  }) {
    return ListRow(
      title: title,
      subtitle: subtitle,
      leading: IconTile(icon),
      semanticLabel: '$title, ${value ? 'on' : 'off'}',
      onTap: onChanged == null ? null : () => onChanged(!value),
      trailing: Switch.adaptive(
        value: value,
        onChanged: onChanged,
        activeTrackColor: AppColors.accent,
      ),
    );
  }

  Widget _updatesGroup() {
    final state = UpdateState.instance;
    final checking = state.checking || state.shorebirdChecking;
    final update = state.update;
    final forced = state.forceUpgrade;
    final patchReady =
        state.shorebirdUpdateAvailable || state.shorebirdRestartReady;
    final failed = state.shorebirdError != null || state.error != null;

    final String status;
    Color? statusColor;
    if (checking) {
      status = 'Checking…';
    } else if (update != null) {
      status = forced
          ? 'Update required: v${update.version}'
          : 'v${update.version} is ready';
      statusColor = forced ? AppColors.red : AppColors.accent;
    } else if (patchReady) {
      status = 'A patch is ready';
      statusColor = AppColors.accent;
    } else if (failed) {
      status = 'Check failed. Tap to retry.';
      statusColor = AppColors.red;
    } else {
      status = 'Up to date';
    }

    final version = _runtimePatch != null && _runtimePatch! > 0
        ? 'v${_prettyVersion(AppVersion.version)} · patch $_runtimePatch'
        : 'v${_prettyVersion(AppVersion.version)}';

    return ListGroup(
      children: [
        ListRow(
          title: 'Updates',
          subtitleWidget: Text(
            status,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: statusColor ?? AppColors.textMuted,
              fontSize: 13,
              fontFamily: 'Satoshi',
            ),
          ),
          leading: IconTile(
            forced ? LucideIcons.triangle_alert : LucideIcons.download,
            color: forced ? AppColors.red : null,
          ),
          onTap: checking || state.downloading ? null : _checkUpdates,
          trailing: checking
              ? SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AppColors.accent,
                  ),
                )
              : Text(
                  version,
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 13,
                    fontFamily: 'Satoshi',
                  ),
                ),
        ),
        if (update != null && !state.downloading)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (update.notes != null && update.notes!.isNotEmpty) ...[
                  Text(
                    update.notes!,
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 13,
                      height: 1.4,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                FilledButton(
                  onPressed: state.downloadAndInstall,
                  style: FilledButton.styleFrom(
                    backgroundColor: forced ? AppColors.red : AppColors.accent,
                    foregroundColor: forced ? Colors.white : AppColors.onAccent,
                    minimumSize: const Size.fromHeight(44),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: Text(forced ? 'Update now' : 'Download and install'),
                ),
              ],
            ),
          ),
        if (state.downloading)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Downloading update…',
                        style: TextStyle(
                          color: AppColors.text,
                          fontSize: 13,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ),
                    Text(
                      '${((state.progress ?? 0) * 100).toInt()}%',
                      style: TextStyle(
                        color: AppColors.accent,
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: AppRadius.pillAll,
                  child: LinearProgressIndicator(
                    value: (state.progress ?? 0).clamp(0.0, 1.0),
                    minHeight: 4,
                    backgroundColor: AppColors.border,
                    valueColor: AlwaysStoppedAnimation(AppColors.accent),
                  ),
                ),
              ],
            ),
          ),
        if (state.error != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
            child: Text(
              state.error!,
              style: TextStyle(
                color: AppColors.red,
                fontSize: 12.5,
                height: 1.4,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
        ListRow(
          title: 'Last updated',
          leading: const IconTile(LucideIcons.rotate_ccw_clock),
          trailing: _value(AppVersion.updatedAt),
        ),
        if (DeviceInfo.model != 'unknown')
          ListRow(
            title: 'Device',
            leading: const IconTile(LucideIcons.smartphone),
            trailing: _value(DeviceInfo.model),
          ),
      ],
    );
  }

  Widget _value(String text) => ConstrainedBox(
    constraints: const BoxConstraints(maxWidth: 170),
    child: Text(
      text,
      textAlign: TextAlign.end,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: TextStyle(
        color: AppColors.textMuted,
        fontSize: 13,
        fontFamily: 'Satoshi',
      ),
    ),
  );
}

// ── Edit profile ──────────────────────────────────────────────────

class _EditProfilePage extends StatefulWidget {
  const _EditProfilePage({required this.role});

  final String role;

  @override
  State<_EditProfilePage> createState() => _EditProfilePageState();
}

class _EditProfilePageState extends State<_EditProfilePage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _email;
  late final TextEditingController _roleCtrl;
  late final String _originalName;
  late final String _originalEmail;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final user = AuthService.user;
    _originalName =
        user?.userMetadata?['full_name'] ?? user?.userMetadata?['name'] ?? '';
    _originalEmail = user?.email ?? '';
    _name = TextEditingController(text: _originalName);
    _email = TextEditingController(text: _originalEmail);
    _roleCtrl = TextEditingController(text: _roleLabel(widget.role));
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _roleCtrl.dispose();
    super.dispose();
  }

  bool get _dirty =>
      _name.text.trim() != _originalName ||
      _email.text.trim() != _originalEmail;

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final name = _name.text.trim();
    final email = _email.text.trim();
    setState(() => _saving = true);
    try {
      await AuthService.instance.auth.updateUser(
        UserAttributes(
          data: {'full_name': name},
          email: email == _originalEmail ? null : email,
        ),
      );
      if (!mounted) return;
      Toast.success(
        context,
        email == _originalEmail
            ? 'Profile updated'
            : 'Profile updated. Check your inbox to confirm the new email.',
      );
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) Toast.error(context, _cleanAuthError(err));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final emailChanged = _email.text.trim() != _originalEmail;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (!_dirty || await confirmDiscard(context)) {
          if (context.mounted) Navigator.of(context).pop();
        }
      },
      child: UnfocusOnTap(
        child: Scaffold(
          appBar: AppBar(
            titleSpacing: 0,
            leading: IconButton(
              tooltip: 'Close',
              icon: const Icon(LucideIcons.x),
              onPressed: () => Navigator.of(context).maybePop(),
            ),
            title: const Text('Profile'),
          ),
          bottomNavigationBar: SaveBar(
            label: 'Save profile',
            saving: _saving,
            onPressed: _save,
          ),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                Center(child: Avatar(_name.text, size: 72)),
                const SizedBox(height: 20),
                LabeledTextField(
                  controller: _name,
                  label: 'Full name',
                  required: true,
                  enabled: !_saving,
                  onChanged: (_) => setState(() {}),
                ),
                LabeledTextField(
                  controller: _email,
                  label: 'Email',
                  required: true,
                  keyboard: TextInputType.emailAddress,
                  enabled: !_saving,
                  onChanged: (_) => setState(() {}),
                  validator: (v) {
                    final t = (v ?? '').trim();
                    if (t.isEmpty) return 'Email is required';
                    if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(t)) {
                      return 'Enter a valid email';
                    }
                    return null;
                  },
                ),
                if (emailChanged)
                  _Hint(
                    icon: LucideIcons.mail,
                    text: 'We send a confirmation link to the new address.',
                    color: AppColors.amber,
                  ),
                if (widget.role.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  LabeledTextField(
                    controller: _roleCtrl,
                    label: 'Role',
                    readOnly: true,
                    enabled: false,
                  ),
                  _Hint(
                    icon: LucideIcons.info,
                    text: 'Only a superadmin can change roles.',
                    color: AppColors.textFaint,
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ── Change password ───────────────────────────────────────────────

class _ChangePasswordPage extends StatefulWidget {
  const _ChangePasswordPage();

  @override
  State<_ChangePasswordPage> createState() => _ChangePasswordPageState();
}

class _ChangePasswordPageState extends State<_ChangePasswordPage> {
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _show = false;
  bool _saving = false;

  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  bool get _longEnough => _password.text.length >= 6;
  bool get _matches => _password.text == _confirm.text;

  Future<void> _save() async {
    if (!_longEnough) {
      return Toast.error(context, 'Password must be at least 6 characters');
    }
    if (!_matches) return Toast.error(context, 'Passwords do not match');
    setState(() => _saving = true);
    try {
      await AuthService.instance.auth.updateUser(
        UserAttributes(password: _password.text),
      );
      if (!mounted) return;
      Toast.success(context, 'Password updated');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) Toast.error(context, _cleanAuthError(err));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _field(
    TextEditingController c,
    String label, {
    String? error,
    TextInputAction action = TextInputAction.next,
  }) {
    return LabeledField(
      label: label,
      child: TextField(
        controller: c,
        obscureText: !_show,
        enabled: !_saving,
        textInputAction: action,
        onChanged: (_) => setState(() {}),
        onSubmitted: action == TextInputAction.done ? (_) => _save() : null,
        decoration: InputDecoration(
          errorText: error,
          prefixIcon: const Icon(LucideIcons.lock, size: 18),
          suffixIcon: IconButton(
            tooltip: _show ? 'Hide password' : 'Show password',
            icon: Icon(_show ? LucideIcons.eye_off : LucideIcons.eye, size: 18),
            onPressed: () => setState(() => _show = !_show),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final mismatch = _confirm.text.isNotEmpty && !_matches;
    final dirty = _password.text.isNotEmpty || _confirm.text.isNotEmpty;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (!dirty || await confirmDiscard(context)) {
          if (context.mounted) Navigator.of(context).pop();
        }
      },
      child: UnfocusOnTap(
        child: Scaffold(
          appBar: AppBar(
            titleSpacing: 0,
            leading: IconButton(
              tooltip: 'Close',
              icon: const Icon(LucideIcons.x),
              onPressed: () => Navigator.of(context).maybePop(),
            ),
            title: const Text('Change password'),
          ),
          bottomNavigationBar: SaveBar(
            label: 'Update password',
            saving: _saving,
            onPressed: _save,
          ),
          body: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              _field(_password, 'New password'),
              _field(
                _confirm,
                'Confirm password',
                error: mismatch ? 'Passwords do not match' : null,
                action: TextInputAction.done,
              ),
              _Hint(
                icon: _longEnough
                    ? LucideIcons.circle_check
                    : LucideIcons.circle,
                text: 'At least 6 characters',
                color: _longEnough ? AppColors.emerald : AppColors.textFaint,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Hint extends StatelessWidget {
  const _Hint({required this.icon, required this.text, required this.color});

  final IconData icon;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(2, 0, 2, 12),
      child: Row(
        children: [
          Icon(icon, size: 15, color: color),
          const SizedBox(width: 6),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                color: color,
                fontSize: 13,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SignedOut extends StatelessWidget {
  const _SignedOut();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: const Center(
        child: SizedBox(
          width: 22,
          height: 22,
          child: CircularProgressIndicator(strokeWidth: 2),
        ),
      ),
    );
  }
}

/// Bottom-sheet PIN setup: enter 4 digits, then confirm. Pops `true` on
/// success via `PinLockService.setPin`.
class _PinSetupSheet extends StatefulWidget {
  const _PinSetupSheet();

  @override
  State<_PinSetupSheet> createState() => _PinSetupSheetState();
}

class _PinSetupSheetState extends State<_PinSetupSheet> {
  String _first = '';
  String _second = '';
  bool _stepConfirm = false;
  bool _error = false;
  bool _busy = false;

  Future<void> _onDigit(String d) async {
    if (_busy || _error) return;
    Haptic.tap();
    setState(() {
      if (!_stepConfirm) {
        if (_first.length < 4) _first += d;
      } else {
        if (_second.length < 4) _second += d;
      }
    });
    if (_stepConfirm && _second.length == 4) {
      if (_first == _second) {
        setState(() => _busy = true);
        await PinLockService.setPin(_first);
        if (!mounted) return;
        Haptic.success();
        Navigator.of(context).pop(true);
      } else {
        setState(() {
          _error = true;
          _second = '';
        });
        if (mounted) Haptic.medium();
        Future.delayed(const Duration(milliseconds: 700), () {
          if (mounted) setState(() => _error = false);
        });
      }
    } else if (!_stepConfirm && _first.length == 4) {
      setState(() => _stepConfirm = true);
    }
  }

  void _backspace() {
    if (_busy || _error) return;
    Haptic.tap();
    setState(() {
      if (!_stepConfirm) {
        if (_first.isNotEmpty) _first = _first.substring(0, _first.length - 1);
      } else if (_second.isNotEmpty) {
        _second = _second.substring(0, _second.length - 1);
      } else {
        // Back past the first confirm digit returns to step 1.
        _stepConfirm = false;
        _first = '';
      }
    });
  }

  String get _current => _stepConfirm ? _second : _first;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        10,
        20,
        16 + MediaQuery.of(context).padding.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SheetGrabber(),
          Text(
            _stepConfirm ? 'Confirm your PIN' : 'Set a 4-digit PIN',
            style: TextStyle(
              color: AppColors.text,
              fontSize: 20,
              fontWeight: FontWeight.w600,
              fontFamily: 'Clash Display',
            ),
          ),
          const SizedBox(height: 4),
          Text(
            _error
                ? 'PINs do not match. Try again.'
                : 'Step ${_stepConfirm ? 2 : 1} of 2',
            style: TextStyle(
              color: _error ? AppColors.red : AppColors.textMuted,
              fontSize: 13,
              fontWeight: _error ? FontWeight.w600 : FontWeight.w400,
              fontFamily: 'Satoshi',
            ),
          ),
          const SizedBox(height: 22),
          PinDots(filled: _current.length, error: _error),
          const SizedBox(height: 24),
          if (_busy)
            Padding(
              padding: const EdgeInsets.all(40),
              child: SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppColors.accent,
                ),
              ),
            )
          else
            PinKeypad(onDigit: _onDigit, onBack: _backspace),
        ],
      ),
    );
  }
}

/// "0.23.1+33" -> "0.23.1 (33)".
String _prettyVersion(String v) {
  final i = v.indexOf('+');
  return i < 0 ? v : '${v.substring(0, i)} (${v.substring(i + 1)})';
}
