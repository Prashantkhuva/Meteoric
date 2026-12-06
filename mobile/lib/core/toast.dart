import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import 'theme.dart';

/// One dark toast style (mockup `.toast`): status icon, message, optional
/// action link (Retry / Undo), countdown bar. Slides in from below, sits
/// above the bottom nav. Replaces raw SnackBars app-wide.
class Toast {
  Toast._();

  static OverlayEntry? _entry;
  static Timer? _timer;
  static final GlobalKey<_ToastHostState> _key = GlobalKey<_ToastHostState>();

  static void success(
    BuildContext context,
    String message, {
    String? action,
    VoidCallback? onAction,
  }) => _show(context, message, ToastType.success, action, onAction);

  static void error(
    BuildContext context,
    String message, {
    String? action,
    VoidCallback? onAction,
  }) => _show(context, message, ToastType.error, action, onAction);

  static void info(
    BuildContext context,
    String message, {
    String? action,
    VoidCallback? onAction,
  }) => _show(context, message, ToastType.info, action, onAction);

  static void _show(
    BuildContext context,
    String message,
    ToastType type, [
    String? action,
    VoidCallback? onAction,
  ]) {
    final overlay = Overlay.of(context, rootOverlay: true);

    _timer?.cancel();
    _removeNow();

    // Sit above bottom nav (72px) when present, else above safe area.
    final mediaPadding = MediaQuery.paddingOf(context);
    final hasNavBar =
        Scaffold.maybeOf(context)?.widget.bottomNavigationBar != null;
    final bottom = mediaPadding.bottom + (hasNavBar ? 84 : 16);

    final duration = Duration(
      seconds: action != null ? 5 : (type == ToastType.error ? 4 : 2),
    );
    final entry = OverlayEntry(
      builder: (_) => _ToastHost(
        key: _key,
        message: message,
        type: type,
        bottomOffset: bottom,
        duration: duration,
        action: action,
        onAction: onAction == null
            ? null
            : () {
                _timer?.cancel();
                _removeNow();
                onAction();
              },
      ),
    );
    _entry = entry;
    overlay.insert(entry);

    _timer = Timer(duration, () async {
      await _key.currentState?.playOut();
      _removeNow();
    });
  }

  static void _removeNow() {
    final entry = _entry;
    _entry = null;
    if (entry != null && entry.mounted) {
      entry.remove();
    }
  }
}

enum ToastType { success, error, info }

class _ToastHost extends StatefulWidget {
  const _ToastHost({
    super.key,
    required this.message,
    required this.type,
    required this.bottomOffset,
    required this.duration,
    this.action,
    this.onAction,
  });

  final String message;
  final ToastType type;
  final double bottomOffset;
  final Duration duration;
  final String? action;
  final VoidCallback? onAction;

  @override
  State<_ToastHost> createState() => _ToastHostState();
}

class _ToastHostState extends State<_ToastHost> with TickerProviderStateMixin {
  late final AnimationController _enter = AnimationController(
    vsync: this,
    duration: AppMotion.slow,
  );
  late final AnimationController _progress = AnimationController(
    vsync: this,
    duration: widget.duration,
  );

  @override
  void initState() {
    super.initState();
    _enter.forward();
    _progress.forward();
  }

  @override
  void dispose() {
    _enter.dispose();
    _progress.dispose();
    super.dispose();
  }

  /// Reverse-enter animation; resolves when safe to unmount.
  Future<void> playOut() async {
    if (!mounted) return;
    try {
      await _enter.reverse();
    } catch (_) {}
  }

  // Fixed dark surface in both themes, so the toast reads the same anywhere.
  Color get _tone => switch (widget.type) {
    ToastType.success => const Color(0xFF6EE7B7),
    ToastType.error => const Color(0xFFFCA5A5),
    ToastType.info => const Color(0xFFAFC0FF),
  };

  IconData get _icon => switch (widget.type) {
    ToastType.success => LucideIcons.circle_check,
    ToastType.error => LucideIcons.circle_alert,
    ToastType.info => LucideIcons.info,
  };

  @override
  Widget build(BuildContext context) {
    final curved = CurvedAnimation(parent: _enter, curve: AppMotion.enter);
    final progress = Tween<double>(begin: 1, end: 0).animate(_progress);

    return Positioned(
      left: 16,
      right: 16,
      bottom: widget.bottomOffset,
      child: FadeTransition(
        opacity: curved,
        child: SlideTransition(
          position: Tween(
            begin: const Offset(0, 0.35),
            end: Offset.zero,
          ).animate(curved),
          child: ScaleTransition(
            scale: Tween<double>(begin: 0.96, end: 1).animate(curved),
            alignment: Alignment.bottomCenter,
            child: _ToastCard(
              message: widget.message,
              tone: _tone,
              icon: _icon,
              progress: progress,
              background: widget.type == ToastType.error
                  ? const Color(0xFF3B1212)
                  : const Color(0xFF101423),
              action: widget.action,
              onAction: widget.onAction,
            ),
          ),
        ),
      ),
    );
  }
}

class _ToastCard extends StatelessWidget {
  const _ToastCard({
    required this.message,
    required this.tone,
    required this.icon,
    required this.progress,
    required this.background,
    this.action,
    this.onAction,
  });

  final String message;
  final Color tone;
  final IconData icon;
  final Animation<double> progress;
  final Color background;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Material(
        color: background,
        borderRadius: BorderRadius.circular(14),
        elevation: 8,
        shadowColor: Colors.black.withValues(alpha: 0.4),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(14, 12, action != null ? 6 : 16, 13),
              child: Row(
                children: [
                  Icon(icon, size: 18, color: tone),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      message,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        fontFamily: 'Satoshi',
                        height: 1.3,
                      ),
                    ),
                  ),
                  if (action != null)
                    TextButton(
                      onPressed: onAction,
                      style: TextButton.styleFrom(
                        foregroundColor: const Color(0xFFAFC0FF),
                        minimumSize: const Size(48, 36),
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        textStyle: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                      child: Text(action!),
                    ),
                ],
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              height: 2,
              child: AnimatedBuilder(
                animation: progress,
                builder: (context, _) => FractionallySizedBox(
                  alignment: Alignment.centerLeft,
                  widthFactor: progress.value.clamp(0.0, 1.0),
                  child: Container(color: tone.withValues(alpha: 0.5)),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
