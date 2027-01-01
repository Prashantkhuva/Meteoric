import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import 'theme.dart';

/// One white pill that drops from the top: status icon, message, optional
/// action link (Retry / Undo). Replaces raw SnackBars app-wide.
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

    final duration = Duration(
      seconds: action != null ? 5 : (type == ToastType.error ? 4 : 2),
    );
    final entry = OverlayEntry(
      builder: (_) => _ToastHost(
        key: _key,
        message: message,
        type: type,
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
    this.action,
    this.onAction,
  });

  final String message;
  final ToastType type;
  final String? action;
  final VoidCallback? onAction;

  @override
  State<_ToastHost> createState() => _ToastHostState();
}

class _ToastHostState extends State<_ToastHost>
    with SingleTickerProviderStateMixin {
  late final AnimationController _enter = AnimationController(
    vsync: this,
    duration: AppMotion.push,
    reverseDuration: AppMotion.slow,
  );

  @override
  void initState() {
    super.initState();
    _enter.forward();
  }

  @override
  void dispose() {
    _enter.dispose();
    super.dispose();
  }

  /// Reverse-enter animation; resolves when safe to unmount.
  Future<void> playOut() async {
    if (!mounted) return;
    try {
      await _enter.reverse();
    } catch (_) {}
  }

  Color get _tone => switch (widget.type) {
    ToastType.success => const Color(0xFF187A43),
    ToastType.error => const Color(0xFFC2321F),
    ToastType.info => AppColors.onAccent,
  };

  IconData get _icon => switch (widget.type) {
    ToastType.success => LucideIcons.circle_check,
    ToastType.error => LucideIcons.circle_alert,
    ToastType.info => LucideIcons.info,
  };

  @override
  Widget build(BuildContext context) {
    return Positioned(
      left: 20,
      right: 20,
      top: MediaQuery.paddingOf(context).top + 10,
      child: SlideTransition(
        position: _enter.drive(
          Tween(
            begin: Offset(0, AppMotion.reduce(context) ? 0 : -2),
            end: Offset.zero,
          ).chain(CurveTween(curve: AppMotion.out)),
        ),
        child: FadeTransition(
          opacity: _enter,
          child: _ToastCard(
            message: widget.message,
            tone: _tone,
            icon: _icon,
            action: widget.action,
            onAction: widget.onAction,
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
    this.action,
    this.onAction,
  });

  final String message;
  final Color tone;
  final IconData icon;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Material(
        color: AppColors.accent,
        // Not a stadium: a long message wraps and keeps its corners.
        borderRadius: BorderRadius.circular(27),
        elevation: 12,
        shadowColor: Colors.black,
        clipBehavior: Clip.antiAlias,
        child: Padding(
          padding: EdgeInsets.fromLTRB(18, 14, action != null ? 8 : 20, 14),
          child: Row(
            children: [
              Icon(icon, size: 18, color: tone),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  message,
                  style: TextStyle(
                    color: AppColors.onAccent,
                    fontSize: 15,
                    fontWeight: FontWeight.w500,
                    fontFamily: 'Bricolage',
                    height: 1.3,
                  ),
                ),
              ),
              if (action != null)
                TextButton(
                  onPressed: onAction,
                  style: TextButton.styleFrom(
                    foregroundColor: AppColors.onAccent,
                    minimumSize: const Size(48, 36),
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    textStyle: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                  child: Text(action!),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
