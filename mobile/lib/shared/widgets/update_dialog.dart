import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/app_version.dart';
import '../../core/theme.dart';
import '../../core/update_state.dart';

/// Full-screen modal dialog for the APK update flow.
///
/// Shows different states: checking, update available, downloading, install
/// permission needed, error. Driven by [UpdateState] singleton.
class UpdateDialog extends StatefulWidget {
  const UpdateDialog({super.key});

  /// Convenience — shows the dialog as a modal barrier.
  static Future<void> show(BuildContext context) {
    return showGeneralDialog(
      context: context,
      barrierDismissible: false,
      barrierLabel: 'Update',
      transitionDuration: const Duration(milliseconds: 250),
      transitionBuilder: (ctx, a1, a2, child) {
        final curved = CurvedAnimation(parent: a1, curve: Curves.easeOutCubic);
        return FadeTransition(
          opacity: curved,
          child: ScaleTransition(
            scale: Tween<double>(begin: 0.95, end: 1).animate(curved),
            child: child,
          ),
        );
      },
      pageBuilder: (_, _, _) => const UpdateDialog(),
    );
  }

  @override
  State<UpdateDialog> createState() => _UpdateDialogState();
}

class _UpdateDialogState extends State<UpdateDialog> {
  final _state = UpdateState.instance;
  DateTime? _downloadStart;

  @override
  void initState() {
    super.initState();
    _state.addListener(_onStateChange);
  }

  @override
  void dispose() {
    _state.removeListener(_onStateChange);
    super.dispose();
  }

  void _onStateChange() {
    if (mounted) setState(() {});

    // Track download start time
    final p = _state.progress;
    if (p != null && p > 0) {
      _downloadStart ??= DateTime.now();
    }

    // Close dialog when download completes and install starts
    if (!_state.downloading &&
        _state.progress == null &&
        _state.error == null &&
        !_state.needsInstallPermission &&
        _downloadStart != null) {
      _downloadStart = null;
      if (mounted) Navigator.of(context).maybePop();
    }
  }

  String _formatDuration(Duration d) {
    if (d.inMinutes > 0) return '${d.inMinutes}m ${d.inSeconds % 60}s';
    return '${d.inSeconds}s';
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_state.downloading && !_state.forceUpgrade,
      child: Dialog(
        backgroundColor: AppColors.card,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 380),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(22, 22, 22, 20),
            child: AnimatedSize(
              duration: const Duration(milliseconds: 200),
              child: _buildContent(),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildContent() {
    if (_state.checking) return _buildChecking();
    if (_state.forceUpgrade) return _buildForceUpgrade();
    if (_state.downloading) return _buildDownloading();
    if (_state.needsInstallPermission) return _buildInstallPermission();
    if (_state.error != null) return _buildError();
    if (_state.update != null) return _buildUpdateAvailable();
    return _buildUpToDate();
  }

  // ── Pieces ──────────────────────────────────────────────────────

  Widget _head(IconData icon, Color color, String title, Widget? sub) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 44,
          height: 44,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Icon(icon, size: 22, color: color),
        ),
        const SizedBox(height: 14),
        Text(
          title,
          style: TextStyle(
            color: AppColors.text,
            fontSize: 20,
            fontWeight: FontWeight.w600,
            fontFamily: 'Clash Display',
          ),
        ),
        if (sub != null) ...[const SizedBox(height: 6), sub],
      ],
    );
  }

  Widget _body(String text) => Text(
    text,
    style: TextStyle(
      color: AppColors.textMuted,
      fontSize: 14,
      height: 1.45,
      fontFamily: 'Satoshi',
    ),
  );

  Widget _versionJump(String next) => Text.rich(
    TextSpan(
      text: 'v${AppVersion.version.split('+').first}  →  ',
      children: [
        TextSpan(
          text: 'v$next',
          style: TextStyle(color: AppColors.text, fontWeight: FontWeight.w700),
        ),
      ],
    ),
    style: TextStyle(
      color: AppColors.textMuted,
      fontSize: 14,
      fontFamily: 'Satoshi',
    ),
  );

  Widget _notes(String? notes) {
    if (notes == null || notes.isEmpty) return const SizedBox.shrink();
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.inputFill,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Text(
        notes,
        style: TextStyle(
          color: AppColors.text,
          fontSize: 13,
          height: 1.55,
          fontFamily: 'Satoshi',
        ),
      ),
    );
  }

  Widget _progress() {
    final progress = _state.progress ?? 0;
    final elapsed = _downloadStart != null
        ? DateTime.now().difference(_downloadStart!)
        : Duration.zero;
    String eta = '';
    if (progress > 0.05 && elapsed.inSeconds > 2) {
      final total = Duration(
        milliseconds: (elapsed.inMilliseconds / progress).round(),
      );
      final remaining = total - elapsed;
      eta = remaining.isNegative
          ? 'Almost done'
          : '~${_formatDuration(remaining)} left';
    }
    final small = TextStyle(
      color: AppColors.textMuted,
      fontSize: 12.5,
      fontFamily: 'Satoshi',
    );
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ClipRRect(
            borderRadius: AppRadius.pillAll,
            child: LinearProgressIndicator(
              value: progress > 0 ? progress : null,
              minHeight: 6,
              backgroundColor: AppColors.overlay,
              valueColor: AlwaysStoppedAnimation<Color>(AppColors.accent),
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: Text(
                  'Downloading… ${(progress * 100).toStringAsFixed(0)}%',
                  style: small,
                ),
              ),
              if (eta.isNotEmpty) Text(eta, style: small),
            ],
          ),
        ],
      ),
    );
  }

  Widget _button(
    String label,
    VoidCallback? onPressed, {
    bool primary = true,
    Color? color,
  }) {
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
    );
    const text = TextStyle(
      fontSize: 15,
      fontWeight: FontWeight.w700,
      fontFamily: 'Satoshi',
    );
    if (!primary) {
      return OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(48),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          foregroundColor: AppColors.text,
          side: BorderSide(color: AppColors.border),
          shape: shape,
          textStyle: text,
        ),
        child: Text(label),
      );
    }
    final bg = color ?? AppColors.accent;
    return FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(48),
        padding: const EdgeInsets.symmetric(horizontal: 12),
        backgroundColor: bg,
        foregroundColor: color != null ? Colors.white : AppColors.onAccent,
        disabledBackgroundColor: bg.withValues(alpha: 0.45),
        disabledForegroundColor: Colors.white,
        shape: shape,
        textStyle: text,
      ),
      child: Text(label),
    );
  }

  Widget _pair(Widget left, Widget right) => Padding(
    padding: const EdgeInsets.only(top: 18),
    child: Row(
      children: [
        Expanded(child: left),
        const SizedBox(width: 10),
        Expanded(child: right),
      ],
    ),
  );

  Widget _single(Widget b) =>
      Padding(padding: const EdgeInsets.only(top: 18), child: b);

  // ── States ──────────────────────────────────────────────────────

  Widget _buildChecking() {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(
              strokeWidth: 2.5,
              color: AppColors.accent,
            ),
          ),
          const SizedBox(width: 14),
          Text(
            'Checking for updates…',
            style: TextStyle(
              color: AppColors.text,
              fontSize: 15,
              fontWeight: FontWeight.w600,
              fontFamily: 'Satoshi',
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildUpdateAvailable() {
    final update = _state.update!;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _head(
          LucideIcons.sparkles,
          AppColors.accent,
          'Update available',
          _versionJump(update.version),
        ),
        _notes(update.notes),
        _pair(
          _button('Later', () {
            _state.dismiss();
            Navigator.of(context).pop();
          }, primary: false),
          _button('Update now', _state.downloadAndInstall),
        ),
      ],
    );
  }

  Widget _buildDownloading() {
    final update = _state.update;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _head(
          LucideIcons.download,
          AppColors.accent,
          'Downloading update',
          update != null ? _versionJump(update.version) : null,
        ),
        _progress(),
        _single(_button('Cancel', _state.cancelDownload, primary: false)),
      ],
    );
  }

  Widget _buildInstallPermission() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _head(
          LucideIcons.shield,
          AppColors.amber,
          'Allow installs',
          _body(
            'Turn on "Install unknown apps" for Meteoric Admin in Android '
            'settings, then come back and tap Install.',
          ),
        ),
        _single(_button('Install', _state.retryInstall)),
      ],
    );
  }

  Widget _buildForceUpgrade() {
    final update = _state.update;
    final downloading = _state.downloading;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _head(
          LucideIcons.shield_alert,
          AppColors.amber,
          'Update required',
          _body(
            'This version is no longer supported. Install '
            '${update != null ? 'v${update.version}' : 'the new version'} '
            'to keep using Meteoric Admin.',
          ),
        ),
        if (downloading) _progress() else _notes(update?.notes),
        if (_state.needsInstallPermission)
          _single(_button('Install', _state.retryInstall))
        else
          _single(
            _button(
              downloading ? 'Installing…' : 'Update now',
              downloading ? null : _state.downloadAndInstall,
            ),
          ),
        if (_state.error != null && !downloading)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(
              _state.error!,
              style: TextStyle(
                color: AppColors.red,
                fontSize: 13,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildError() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _head(
          LucideIcons.circle_alert,
          AppColors.red,
          'Update failed',
          _body(_state.error!),
        ),
        _pair(
          _button('Close', () => Navigator.of(context).pop(), primary: false),
          _button('Retry', _state.downloadAndInstall),
        ),
      ],
    );
  }

  Widget _buildUpToDate() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _head(
          LucideIcons.circle_check,
          AppColors.emerald,
          "You're up to date",
          _body('v${_state.update?.version ?? AppVersion.version}'),
        ),
        _single(
          _button('OK', () => Navigator.of(context).pop(), primary: false),
        ),
      ],
    );
  }
}
