import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/native.dart';
import '../../core/theme.dart';
import 'hub.dart';
import 'list_kit.dart';

/// Screen with a back arrow, a big title and its own scrolling [body]. The
/// title folds away while the keyboard is up, so the fields keep the room.
class AppScaffold extends StatelessWidget {
  const AppScaffold({
    super.key,
    required this.title,
    this.actions,
    this.body,
    this.bottomBar,
  });

  final String title;
  final List<Widget>? actions;
  final Widget? body;
  final Widget? bottomBar;

  @override
  Widget build(BuildContext context) {
    final typing = MediaQuery.viewInsetsOf(context).bottom > 0;
    return Scaffold(
      bottomNavigationBar: bottomBar,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 8, 0),
              child: Row(
                children: [
                  if (Navigator.of(context).canPop()) const PageBack(),
                  const Spacer(),
                  ...?actions,
                ],
              ),
            ),
            AnimatedSize(
              duration: AppMotion.reduce(context)
                  ? Duration.zero
                  : AppMotion.pop,
              curve: AppMotion.out,
              alignment: Alignment.bottomCenter,
              child: typing
                  ? const SizedBox(width: double.infinity)
                  : Padding(
                      padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
                      child: ScreenTitle(title),
                    ),
            ),
            Expanded(child: body ?? const SizedBox.shrink()),
          ],
        ),
      ),
    );
  }
}

/// KPI stat card used on the dashboard. Supports an icon chip, accent
/// coloring and tap navigation.
class KpiCard extends StatelessWidget {
  const KpiCard({
    super.key,
    required this.label,
    required this.value,
    this.sub,
    this.subColor,
    this.icon,
    this.accent,
    this.onTap,
  });

  final String label;
  final String value;
  final String? sub;
  final Color? subColor;
  final IconData? icon;
  final Color? accent;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final accentColor = accent ?? AppColors.textFaint;
    Widget card = Semantics(
      label: '$label: $value${sub != null ? ', $sub' : ''}',
      button: onTap != null,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: AppRadius.xlAll,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                ),
                if (icon != null)
                  Container(
                    width: 30,
                    height: 30,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: accentColor.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(9),
                    ),
                    child: Icon(icon, size: 15, color: accentColor),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              value,
              style: AppText.tabular(
                TextStyle(
                  color: AppColors.text,
                  fontSize: 24,
                  fontWeight: FontWeight.w500,
                  letterSpacing: -0.5,
                  fontFamily: 'Bricolage',
                  height: 1.1,
                ),
              ),
            ),
            if (sub != null) ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  Container(
                    width: 5,
                    height: 5,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: subColor ?? AppColors.textMuted,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      sub!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: subColor ?? AppColors.textMuted,
                        fontSize: 11,
                        fontFamily: 'Bricolage',
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
    if (onTap != null) {
      card = Pressable(onPressed: onTap, child: card);
    }
    return card;
  }
}

/// Card container with optional header row.
class SectionCard extends StatelessWidget {
  const SectionCard({
    super.key,
    this.title,
    this.trailing,
    this.child,
    this.padding = const EdgeInsets.all(16),
  });

  final String? title;
  final Widget? trailing;
  final Widget? child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: AppElevation.card,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (title != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    title!,
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 15,
                      fontWeight: FontWeight.w500,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                  ?trailing,
                ],
              ),
            ),
          Padding(padding: padding, child: child),
        ],
      ),
    );
  }
}

/// Icon resting on a half-circle, the shape of the logo: empty and error
/// states.
class DomeIcon extends StatelessWidget {
  const DomeIcon(this.icon, {super.key, this.color});

  final IconData icon;
  final Color? color;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: AppMotion.reduce(context) ? 1 : 0, end: 1),
    duration: const Duration(milliseconds: 800),
    curve: AppMotion.out,
    builder: (context, t, child) => Opacity(
      opacity: t.clamp(0, 1),
      child: Transform.scale(
        scaleY: 0.3 + 0.7 * t,
        alignment: Alignment.bottomCenter,
        child: child,
      ),
    ),
    child: Container(
      width: 132,
      height: 66,
      padding: const EdgeInsets.only(top: 14),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(66)),
      ),
      child: Icon(icon, color: color ?? AppColors.text, size: 28),
    ),
  );
}

/// Empty state placeholder — centered in parent.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.message,
    this.title,
    this.icon,
    this.action,
    this.onAction,
    this.secondaryAction,
    this.onSecondary,
  });

  final String message;
  final String? title;
  final IconData? icon;
  final String? action;
  final VoidCallback? onAction;

  /// Optional outlined second action under the primary one.
  final String? secondaryAction;
  final VoidCallback? onSecondary;

  @override
  Widget build(BuildContext context) {
    // Scrolls instead of overflowing when the area is short (landscape, split views).
    return LayoutBuilder(
      builder: (context, box) => SingleChildScrollView(
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: box.maxHeight),
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (icon != null) ...[
                    DomeIcon(icon!),
                    const SizedBox(height: 20),
                  ],
                  if (title != null) ...[
                    Text(
                      title!,
                      textAlign: TextAlign.center,
                      style: AppText.display(
                        TextStyle(color: AppColors.text, fontSize: 24),
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  Text(
                    message,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 14,
                      height: 1.45,
                      fontFamily: 'Bricolage',
                    ),
                  ),
                  if (action != null && onAction != null) ...[
                    const SizedBox(height: 20),
                    AccentButton(
                      onPressed: onAction,
                      height: 44,
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: Text(action!),
                    ),
                  ],
                  if (secondaryAction != null && onSecondary != null) ...[
                    const SizedBox(height: 10),
                    GhostButton(
                      onPressed: onSecondary,
                      height: 44,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        child: Text(secondaryAction!),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Bottom pagination bar: Prev / "1 of N" / Next.
class PaginationBar extends StatelessWidget {
  const PaginationBar({
    super.key,
    required this.page,
    required this.total,
    required this.pageSize,
    required this.onPageChanged,
  });

  final int page;
  final int total;
  final int pageSize;
  final ValueChanged<int> onPageChanged;

  int get _pages => (total / pageSize).ceil().clamp(1, 1 << 31);

  @override
  Widget build(BuildContext context) {
    Widget arrow(IconData icon, String tip, int? to) => IconButton.filled(
      tooltip: tip,
      onPressed: to == null ? null : () => onPageChanged(to),
      style: IconButton.styleFrom(
        backgroundColor: AppColors.card,
        disabledBackgroundColor: AppColors.card,
        minimumSize: const Size(44, 44),
      ),
      icon: Icon(
        icon,
        size: 18,
        color: to == null ? AppColors.textFaint : AppColors.text,
      ),
    );
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      color: AppColors.background,
      child: SafeArea(
        top: false,
        child: Row(
          children: [
            arrow(
              LucideIcons.chevron_left,
              'Previous page',
              page > 1 ? page - 1 : null,
            ),
            Expanded(
              child: Text(
                'Page $page of $_pages',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                  fontFamily: 'Bricolage',
                ),
              ),
            ),
            arrow(
              LucideIcons.chevron_right,
              'Next page',
              page < _pages ? page + 1 : null,
            ),
          ],
        ),
      ),
    );
  }
}

/// Label + value row inside detail views.
class DetailRow extends StatelessWidget {
  const DetailRow({
    super.key,
    required this.label,
    required this.value,
    this.valueColor,
    this.strong = false,
  });

  final String label;
  final String value;
  final Color? valueColor;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 9),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: TextStyle(
              color: AppColors.textMuted,
              fontSize: 13.5,
              fontFamily: 'Bricolage',
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: TextStyle(
                color: valueColor ?? AppColors.text,
                fontSize: strong ? 15 : 13.5,
                fontWeight: FontWeight.w500,
                height: 1.4,
                fontFamily: 'Bricolage',
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Compact Call / WhatsApp actions for a phone number.
/// Renders nothing when the number is missing.
class ContactQuickActions extends StatelessWidget {
  const ContactQuickActions({super.key, required this.phone});

  final String? phone;

  static String? _digits(String raw, {bool keepPlus = false}) {
    final cleaned = raw.replaceAll(RegExp(r'[^\d+]'), '');
    if (cleaned.isEmpty || cleaned == '+') return null;
    return keepPlus ? cleaned : cleaned.replaceAll('+', '');
  }

  @override
  Widget build(BuildContext context) {
    final raw = (phone ?? '').trim();
    if (raw.isEmpty || raw == '—') return const SizedBox.shrink();
    final tel = _digits(raw, keepPlus: true);
    final wa = _digits(raw);
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Wrap(
        spacing: 8,
        runSpacing: 6,
        children: [
          if (tel != null)
            _ContactActionChip(
              icon: LucideIcons.phone,
              label: 'Call',
              onTap: () => Native.openUrl('tel:$tel'),
            ),
          if (wa != null && wa.isNotEmpty)
            _ContactActionChip(
              icon: LucideIcons.message_circle,
              label: 'WhatsApp',
              onTap: () => Native.openUrl('https://wa.me/$wa'),
            ),
        ],
      ),
    );
  }
}

class _ContactActionChip extends StatelessWidget {
  const _ContactActionChip({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: AppRadius.pillAll,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: AppColors.accentSoft,
          borderRadius: AppRadius.pillAll,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 13, color: AppColors.accent),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                color: AppColors.accent,
                fontSize: 11.5,
                fontWeight: FontWeight.w500,
                fontFamily: 'Bricolage',
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Full-screen loading indicator matching the web admin's "Loading..." state.
class LoadingView extends StatelessWidget {
  const LoadingView({super.key, this.label = 'Loading...'});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const AppSpinner(size: 32),
          const SizedBox(height: 16),
          Text(
            label,
            style: TextStyle(
              color: AppColors.textMuted,
              fontSize: 13,
              fontFamily: 'Bricolage',
            ),
          ),
        ],
      ),
    );
  }
}

/// A status: coloured dot and word, no box. Drafts get a hollow dot.
class StatusPill extends StatelessWidget {
  const StatusPill({
    super.key,
    required this.label,
    required this.color,
    this.dot = true,
    this.dense = false,
  });

  final String label;
  final Color color;
  final bool dot;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (dot) ...[
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(
              color: label == 'Draft' ? null : color,
              border: Border.all(color: color, width: 1.5),
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
        ],
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: color,
              fontSize: dense ? 12.5 : 13,
              fontWeight: FontWeight.w500,
              fontFamily: 'Bricolage',
            ),
          ),
        ),
      ],
    );
  }
}

/// Staggered entrance for list items: fade + 14px rise, 30ms stagger, cap 8.
/// Wrap each item on first load only.
class EntranceFade extends StatelessWidget {
  const EntranceFade({super.key, required this.index, required this.child});

  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final delay = (index.clamp(0, 8) * 30);
    if (AppMotion.reduce(context)) return child;
    return child
        .animate(delay: Duration(milliseconds: delay))
        .fadeIn(duration: const Duration(milliseconds: 300))
        .moveY(
          begin: 14,
          end: 0,
          duration: AppMotion.push,
          curve: AppMotion.out,
        );
  }
}

/// White pill that floats over a list: its one main action.
class AppFab extends StatelessWidget {
  const AppFab({
    super.key,
    required this.onPressed,
    this.icon = LucideIcons.plus,
    this.tooltip,
    this.label,
  });

  final VoidCallback onPressed;
  final IconData icon;
  final String? tooltip;

  /// Text beside the icon ("New lead"): extended FAB, mockup `.fab`.
  final String? label;

  @override
  Widget build(BuildContext context) {
    void tap() {
      Haptic.tap();
      onPressed();
    }

    const shape = StadiumBorder();
    final fab = label == null
        ? FloatingActionButton(
            tooltip: tooltip,
            elevation: 6,
            highlightElevation: 2,
            onPressed: tap,
            backgroundColor: AppColors.accent,
            foregroundColor: AppColors.onAccent,
            shape: shape,
            child: Icon(icon, size: 22),
          )
        : FloatingActionButton.extended(
            tooltip: tooltip,
            elevation: 6,
            highlightElevation: 2,
            onPressed: tap,
            backgroundColor: AppColors.accent,
            foregroundColor: AppColors.onAccent,
            shape: shape,
            icon: Icon(icon, size: 20),
            label: Text(
              label!,
              style: const TextStyle(
                fontFamily: 'Bricolage',
                fontSize: 15,
                fontWeight: FontWeight.w500,
              ),
            ),
          );
    return fab
        .animate()
        .scale(
          delay: AppMotion.slow,
          duration: AppMotion.base,
          curve: AppMotion.enter,
          begin: const Offset(0.85, 0.85),
          end: const Offset(1, 1),
        )
        .fadeIn(
          delay: AppMotion.slow,
          duration: AppMotion.base,
          curve: AppMotion.enter,
        );
  }
}

/// Dialog: rises a little, settles softly. Drop-in for showDialog.
Future<T?> showAppDialog<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool barrierDismissible = true,
}) {
  return showGeneralDialog<T>(
    context: context,
    barrierDismissible: barrierDismissible,
    barrierLabel: MaterialLocalizations.of(context).dialogLabel,
    barrierColor: AppColors.overlayScrim,
    transitionDuration: const Duration(milliseconds: 350),
    pageBuilder: (ctx, _, _) => builder(ctx),
    transitionBuilder: (ctx, animation, _, child) {
      final fade = FadeTransition(opacity: animation, child: child);
      if (AppMotion.reduce(ctx)) return fade;
      final curved = animation.drive(CurveTween(curve: AppMotion.out));
      return SlideTransition(
        position: curved.drive(
          Tween(begin: const Offset(0, 0.04), end: Offset.zero),
        ),
        child: ScaleTransition(
          scale: curved.drive(Tween(begin: 0.94, end: 1)),
          child: fade,
        ),
      );
    },
  );
}

/// Bottom sheet with the curved top of the logo. It rises with a long soft
/// landing; drag down to close. Reduced motion: fade only.
Future<T?> showAppSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool isScrollControlled = false,
}) {
  return showGeneralDialog<T>(
    context: context,
    barrierDismissible: true,
    barrierLabel: MaterialLocalizations.of(context).closeButtonLabel,
    barrierColor: AppColors.overlayScrim,
    transitionDuration: AppMotion.sheet,
    pageBuilder: (ctx, _, _) {
      final mq = MediaQuery.of(ctx);
      return Align(
        alignment: Alignment.bottomCenter,
        child: Padding(
          padding: EdgeInsets.only(bottom: mq.viewInsets.bottom),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: mq.size.height * (isScrollControlled ? 1 : 0.92),
            ),
            child: _SheetDrag(
              child: Material(
                type: MaterialType.transparency,
                child: CustomPaint(
                  painter: const _CurvedSheetPainter(),
                  child: Padding(
                    padding: const EdgeInsets.only(top: _sheetCurve * 0.6),
                    child: builder(ctx),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    },
    transitionBuilder: (ctx, animation, _, child) {
      if (AppMotion.reduce(ctx)) {
        return FadeTransition(opacity: animation, child: child);
      }
      return SlideTransition(
        position: animation.drive(
          Tween(
            begin: const Offset(0, 1),
            end: Offset.zero,
          ).chain(CurveTween(curve: AppMotion.out)),
        ),
        child: child,
      );
    },
  );
}

const _sheetCurve = 40.0;

/// Sheet fill whose top edge is a shallow arc.
class _CurvedSheetPainter extends CustomPainter {
  const _CurvedSheetPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..moveTo(0, _sheetCurve)
      ..arcToPoint(
        Offset(size.width, _sheetCurve),
        radius: Radius.elliptical(size.width / 2, _sheetCurve),
      )
      // Past the bottom edge, so a hard flick never shows a gap.
      ..lineTo(size.width, size.height + 60)
      ..lineTo(0, size.height + 60)
      ..close();
    canvas.drawPath(path, Paint()..color = AppColors.card);
  }

  @override
  bool shouldRepaint(_CurvedSheetPainter old) => false;
}

/// Drag a sheet down to close it: past a quarter of its height or a quick
/// flick pops it; otherwise it springs back.
class _SheetDrag extends StatefulWidget {
  const _SheetDrag({required this.child});

  final Widget child;

  @override
  State<_SheetDrag> createState() => _SheetDragState();
}

class _SheetDragState extends State<_SheetDrag>
    with SingleTickerProviderStateMixin {
  late final AnimationController _back =
      AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 450),
      )..addListener(
        () => setState(
          () => _dy = _from * (1 - AppMotion.out.transform(_back.value)),
        ),
      );
  double _dy = 0;
  double _from = 0;

  void _end(DragEndDetails d) {
    final h = context.size?.height ?? 1;
    if (_dy > h * 0.25 || d.velocity.pixelsPerSecond.dy > 700) {
      Navigator.of(context).maybePop();
      return;
    }
    _from = _dy;
    _back.forward(from: 0);
  }

  @override
  void dispose() {
    _back.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => GestureDetector(
    onVerticalDragUpdate: (d) {
      _back.stop();
      setState(() => _dy = (_dy + d.delta.dy).clamp(0.0, double.infinity));
    },
    onVerticalDragEnd: _end,
    child: Transform.translate(offset: Offset(0, _dy), child: widget.child),
  );
}

/// Confirm dialog (mockup "Delete confirm"): icon tile, title, message,
/// Cancel + confirm buttons. Destructive confirms are red. Returns true
/// only when confirmed.
Future<bool> showConfirmDialog(
  BuildContext context, {
  required String title,
  String? message,
  String confirmLabel = 'Confirm',
  String cancelLabel = 'Cancel',
  bool destructive = false,
  IconData? icon,
}) async {
  final color = destructive ? AppColors.red : AppColors.accent;
  final result = await showAppDialog<bool>(
    context: context,
    builder: (ctx) => Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 24),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 26, 22, 22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(
              icon ??
                  (destructive ? LucideIcons.trash : LucideIcons.circle_check),
              size: 26,
              color: color,
            ),
            const SizedBox(height: 16),
            Text(
              title,
              style: AppText.display(
                TextStyle(color: AppColors.text, fontSize: 24, height: 1.15),
              ),
            ),
            if (message != null) ...[
              const SizedBox(height: 6),
              Text(
                message,
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 14,
                  height: 1.45,
                  fontFamily: 'Bricolage',
                ),
              ),
            ],
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: GhostButton(
                    onPressed: () => Navigator.pop(ctx, false),
                    child: Text(cancelLabel),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: AccentButton(
                    backgroundColor: color,
                    onPressed: () => Navigator.pop(ctx, true),
                    child: Text(confirmLabel),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    ),
  );
  return result == true;
}
