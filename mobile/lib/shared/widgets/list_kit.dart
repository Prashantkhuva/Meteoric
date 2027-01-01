import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/native.dart';
import '../../core/theme.dart';
import 'rolling_number.dart';

/// Building blocks shared by list and detail screens.

TextStyle _sat(
  double size, {
  Color? color,
  FontWeight weight = FontWeight.w500,
  double? height,
}) => TextStyle(
  fontFamily: 'Bricolage',
  fontSize: size,
  fontWeight: weight,
  color: color ?? AppColors.text,
  height: height,
);

/// Large screen title with an optional muted count: "Leads 48".
class ScreenTitle extends StatelessWidget {
  const ScreenTitle(this.title, {super.key, this.count});

  final String title;
  final int? count;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.baseline,
      textBaseline: TextBaseline.alphabetic,
      children: [
        Flexible(
          child: Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppText.display(
              TextStyle(color: AppColors.text, fontSize: 40, height: 1.05),
              tabular: false,
            ),
          ),
        ),
        if (count != null) ...[
          const SizedBox(width: 8),
          RollingNumber(
            '$count',
            style: _sat(
              15,
              color: AppColors.textFaint,
              weight: FontWeight.w500,
            ),
          ),
        ],
      ],
    );
  }
}

/// Search input: a 50 px pill, leading search icon, clear button.
class SearchField extends StatelessWidget {
  const SearchField({
    super.key,
    required this.controller,
    required this.hint,
    this.onChanged,
    this.onClear,
    this.focusNode,
    this.autofocus = false,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final String hint;
  final ValueChanged<String>? onChanged;
  final VoidCallback? onClear;
  final FocusNode? focusNode;
  final bool autofocus;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: controller,
      builder: (context, value, _) => SizedBox(
        height: 50,
        child: TextField(
          controller: controller,
          focusNode: focusNode,
          autofocus: autofocus,
          onChanged: onChanged,
          onSubmitted: onSubmitted,
          textInputAction: TextInputAction.search,
          style: _sat(16, weight: FontWeight.w400),
          decoration: InputDecoration(
            hintText: hint,
            hintStyle: _sat(
              16,
              color: AppColors.textFaint,
              weight: FontWeight.w400,
            ),
            isDense: true,
            filled: true,
            fillColor: AppColors.card,
            border: _pill(Colors.transparent),
            enabledBorder: _pill(Colors.transparent),
            focusedBorder: _pill(AppColors.textFaint),
            contentPadding: const EdgeInsets.symmetric(vertical: 14),
            prefixIcon: Padding(
              padding: const EdgeInsets.only(left: 18, right: 10),
              child: Icon(
                LucideIcons.search,
                size: 19,
                color: AppColors.textFaint,
              ),
            ),
            suffixIcon: value.text.isEmpty
                ? null
                : IconButton(
                    tooltip: 'Clear search',
                    icon: Icon(
                      LucideIcons.x,
                      size: 16,
                      color: AppColors.textMuted,
                    ),
                    onPressed: () {
                      controller.clear();
                      onClear?.call();
                    },
                  ),
          ),
        ),
      ),
    );
  }
}

OutlineInputBorder _pill(Color color) => OutlineInputBorder(
  borderRadius: AppRadius.pillAll,
  borderSide: BorderSide(color: color),
);

/// Horizontally scrolling chip row with the page's side padding.
class ChipRow extends StatelessWidget {
  const ChipRow({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 40,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        itemCount: children.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (_, i) => children[i],
      ),
    );
  }
}

/// Filter chip: outlined, grey fill when selected, optional icon and count.
class AppChip extends StatelessWidget {
  const AppChip({
    super.key,
    required this.label,
    this.selected = false,
    this.count,
    this.icon,
    this.onTap,
    this.badge = false,
  });

  final String label;
  final bool selected;
  final int? count;
  final IconData? icon;
  final VoidCallback? onTap;

  /// Small accent dot after the label (e.g. "filters active").
  final bool badge;

  @override
  Widget build(BuildContext context) {
    final fg = selected ? AppColors.text : AppColors.textMuted;
    return Semantics(
      button: true,
      selected: selected,
      label: count == null ? label : '$label, $count',
      excludeSemantics: true,
      child: AnimatedContainer(
        duration: AppMotion.slow,
        constraints: const BoxConstraints(minHeight: 40),
        decoration: ShapeDecoration(
          color: selected ? AppColors.cardRaised : Colors.transparent,
          shape: StadiumBorder(
            side: BorderSide(
              color: selected ? AppColors.cardRaised : AppColors.border,
            ),
          ),
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onTap == null
                ? null
                : () {
                    Haptic.tap();
                    onTap!();
                  },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 15),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (icon != null) ...[
                    Icon(icon, size: 15, color: fg),
                    const SizedBox(width: 6),
                  ],
                  Text(label, style: _sat(14, color: fg)),
                  if (count != null) ...[
                    const SizedBox(width: 6),
                    Text('$count', style: _sat(13, color: AppColors.textFaint)),
                  ],
                  if (badge) ...[
                    const SizedBox(width: 6),
                    Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: AppColors.accent,
                        shape: BoxShape.circle,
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

/// Section heading with an optional trailing link ("See all").
class SectionHead extends StatelessWidget {
  const SectionHead(
    this.title, {
    super.key,
    this.action,
    this.onAction,
    this.padding = const EdgeInsets.fromLTRB(0, 34, 0, 6),
  });

  final String title;
  final String? action;
  final VoidCallback? onAction;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: padding,
      child: Row(
        children: [
          Expanded(
            child: Text(
              title,
              style: AppText.display(_sat(17), tabular: false),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (action != null)
            GestureDetector(
              onTap: onAction,
              behavior: HitTestBehavior.opaque,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Text(
                  action!,
                  style: _sat(
                    15,
                    color: AppColors.textMuted,
                    weight: FontWeight.w400,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Initials in a tinted circle.
class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 42});

  final String? name;
  final double size;

  static String initials(String? name) {
    final parts = (name ?? '')
        .trim()
        .split(RegExp(r'\s+'))
        .where((w) => w.isNotEmpty)
        .take(2);
    final s = parts.map((w) => w.characters.first.toUpperCase()).join();
    return s.isEmpty ? '?' : s;
  }

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: AppColors.tint,
          shape: BoxShape.circle,
        ),
        child: Text(
          initials(name),
          style: _sat(
            size * 0.36,
            color: AppColors.accent,
            weight: FontWeight.w500,
          ),
        ),
      ),
    );
  }
}

/// The client's colour with its initial: marks anything that belongs to them.
class ClientSwatch extends StatelessWidget {
  const ClientSwatch({super.key, this.id, this.name, this.size = 42});

  final Object? id;
  final String? name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = ClientColor.of(id ?? name);
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: c.fill,
          borderRadius: BorderRadius.circular(size * 0.31),
        ),
        child: Text(
          Avatar.initials(name).characters.first,
          style: _sat(size * 0.36, color: c.ink),
        ),
      ),
    );
  }
}

/// Progress as equal short bars: [done] of [total] filled. Fills left to
/// right when it appears or moves on.
class StepMeter extends StatelessWidget {
  const StepMeter({
    super.key,
    required this.done,
    required this.total,
    this.color,
    this.height = 4,
  });

  final int done;
  final int total;
  final Color? color;
  final double height;

  @override
  Widget build(BuildContext context) {
    Widget bar(Color color) => DecoratedBox(
      decoration: BoxDecoration(color: color, borderRadius: AppRadius.pillAll),
    );
    return Semantics(
      label: 'Step $done of $total',
      child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: done.toDouble()),
        duration: AppMotion.reduce(context)
            ? Duration.zero
            : const Duration(milliseconds: 800),
        curve: AppMotion.out,
        builder: (context, v, _) => SizedBox(
          height: height,
          child: Row(
            children: [
              for (var i = 0; i < total; i++) ...[
                if (i > 0) const SizedBox(width: 3),
                Expanded(
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      bar(AppColors.cardRaised),
                      FractionallySizedBox(
                        alignment: Alignment.centerLeft,
                        widthFactor: (v - i).clamp(0.0, 1.0),
                        child: bar(color ?? AppColors.text),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Round 44 px button on a grey disc: header actions and contact buttons.
class CircleButton extends StatelessWidget {
  const CircleButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.dot = false,
    this.size = 44,
    this.fill,
    this.color,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  final bool dot;
  final double size;
  final Color? fill;
  final Color? color;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: tooltip,
    excludeSemantics: true,
    child: Tooltip(
      message: tooltip,
      child: Pressable(
        scale: 0.92,
        onPressed: onPressed,
        child: Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            color: fill ?? AppColors.card,
            shape: BoxShape.circle,
          ),
          child: Stack(
            alignment: Alignment.center,
            children: [
              Icon(icon, size: size * 0.45, color: color ?? AppColors.text),
              if (dot)
                Positioned(
                  top: size * 0.22,
                  right: size * 0.24,
                  child: Container(
                    width: 9,
                    height: 9,
                    decoration: BoxDecoration(
                      color: AppColors.red,
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: fill ?? AppColors.card,
                        width: 1.5,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    ),
  );
}

/// Rounded square icon tile (42, radius 13), tinted by [color].
class IconTile extends StatelessWidget {
  const IconTile(this.icon, {super.key, this.color, this.size = 42});

  final IconData icon;
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = color ?? AppColors.accent;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: color == null ? AppColors.tint : c.withValues(alpha: 0.1),
        shape: BoxShape.circle,
      ),
      child: Icon(icon, size: size * 0.45, color: c),
    );
  }
}

/// One list row: leading, title + subtitle, trailing, optional chevron.
class ListRow extends StatelessWidget {
  const ListRow({
    super.key,
    required this.title,
    this.subtitle,
    this.leading,
    this.trailing,
    this.onTap,
    this.onLongPress,
    this.chevron = false,
    this.selected = false,
    this.semanticLabel,
    this.subtitleMaxLines = 1,
    this.titleColor,
    this.titleMaxLines = 1,
    this.subtitleWidget,
  });

  final String title;
  final String? subtitle;

  /// Rich subtitle; takes precedence over [subtitle].
  final Widget? subtitleWidget;
  final Widget? leading;
  final Widget? trailing;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final bool chevron;
  final bool selected;
  final String? semanticLabel;
  final int subtitleMaxLines;
  final Color? titleColor;
  final int titleMaxLines;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: onTap != null,
      selected: selected,
      label: semanticLabel,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          onLongPress: onLongPress,
          splashColor: Colors.transparent,
          highlightColor: AppColors.pressedFill,
          child: AnimatedContainer(
            duration: AppMotion.slow,
            curve: AppMotion.out,
            color: selected ? AppColors.card : Colors.transparent,
            padding: EdgeInsets.symmetric(
              horizontal: selected ? 12 : 0,
              vertical: 14,
            ),
            child: Row(
              children: [
                if (leading != null) ...[leading!, const SizedBox(width: 14)],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        title,
                        maxLines: titleMaxLines,
                        overflow: TextOverflow.ellipsis,
                        style: _sat(
                          16,
                          color: titleColor,
                        ).copyWith(letterSpacing: -0.16),
                      ),
                      if (subtitleWidget != null) ...[
                        const SizedBox(height: 2),
                        subtitleWidget!,
                      ] else if (subtitle != null && subtitle!.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          subtitle!,
                          maxLines: subtitleMaxLines,
                          overflow: TextOverflow.ellipsis,
                          style: _sat(
                            13.5,
                            color: AppColors.textMuted,
                            weight: FontWeight.w400,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                if (trailing != null) ...[const SizedBox(width: 10), trailing!],
                if (chevron) ...[
                  const SizedBox(width: 6),
                  Icon(
                    LucideIcons.chevron_right,
                    size: 16,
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

/// Trailing column: top widget + small muted caption under it.
class RowEnd extends StatelessWidget {
  const RowEnd({super.key, required this.top, this.caption, this.bottom});

  final Widget top;
  final String? caption;

  /// Widget under [top]; takes precedence over [caption].
  final Widget? bottom;

  @override
  Widget build(BuildContext context) {
    final under =
        bottom ??
        (caption != null && caption!.isNotEmpty
            ? Text(caption!, style: _sat(12.5, color: AppColors.textMuted))
            : null);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        top,
        if (under != null) ...[const SizedBox(height: 4), under],
      ],
    );
  }
}

/// Rows with hairlines between them, straight on the page (non-scrolling).
class ListGroup extends StatelessWidget {
  const ListGroup({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0) Divider(height: 1, color: AppColors.border),
          children[i],
        ],
      ],
    );
  }
}

/// Scrollable list of rows with hairlines, for long or paginated lists.
class SliverListGroup extends StatelessWidget {
  const SliverListGroup({
    super.key,
    required this.itemCount,
    required this.itemBuilder,
  });

  final int itemCount;
  final IndexedWidgetBuilder itemBuilder;

  @override
  Widget build(BuildContext context) {
    return SliverList.separated(
      itemCount: itemCount,
      separatorBuilder: (_, _) => Divider(height: 1, color: AppColors.border),
      itemBuilder: itemBuilder,
    );
  }
}

/// Label / value rows. Values are right-aligned.
class KvCard extends StatelessWidget {
  const KvCard({super.key, required this.rows});

  /// Rows with an empty or null value are skipped.
  final List<(String, String?)> rows;

  @override
  Widget build(BuildContext context) {
    final shown = rows
        .where((r) => r.$2 != null && r.$2!.trim().isNotEmpty && r.$2 != '—')
        .toList();
    if (shown.isEmpty) return const SizedBox.shrink();
    return ListGroup(
      children: [
        for (final (k, v) in shown)
          // Long free text (notes, details) reads as a paragraph under its label.
          if (v!.length > 48 || v.contains('\n'))
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    k,
                    style: _sat(
                      15,
                      color: AppColors.textMuted,
                      weight: FontWeight.w400,
                    ),
                  ),
                  const SizedBox(height: 4),
                  SelectableText(
                    v,
                    style: _sat(15, height: 1.45, weight: FontWeight.w400),
                  ),
                ],
              ),
            )
          else
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 14),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    k,
                    style: _sat(
                      15,
                      color: AppColors.textMuted,
                      weight: FontWeight.w400,
                    ),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: SelectableText(
                      v,
                      textAlign: TextAlign.right,
                      style: _sat(15, height: 1.35),
                    ),
                  ),
                ],
              ),
            ),
      ],
    );
  }
}

/// Custom checkbox: 24px circle that fills white.
class CheckMark extends StatelessWidget {
  const CheckMark({super.key, required this.checked});

  final bool checked;

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: AppMotion.slow,
      width: 24,
      height: 24,
      decoration: BoxDecoration(
        color: checked ? AppColors.accent : Colors.transparent,
        shape: BoxShape.circle,
        border: Border.all(
          color: checked ? AppColors.accent : AppColors.textFaint,
          width: 1.5,
        ),
      ),
      child: checked
          ? Icon(LucideIcons.check, size: 14, color: AppColors.onAccent)
          : null,
    );
  }
}

/// Lead temperature: flame / sun / snowflake + label, coloured.
class ScoreTag extends StatelessWidget {
  const ScoreTag({super.key, required this.category, this.score});

  final String? category;
  final num? score;

  @override
  Widget build(BuildContext context) {
    final (label, color, icon) = switch (category) {
      'hot' => ('Hot', AppColors.red, LucideIcons.flame),
      'warm' => ('Warm', AppColors.amber, LucideIcons.sun),
      'cold' => ('Cold', AppColors.textMuted, LucideIcons.snowflake),
      _ => (null, AppColors.textFaint, LucideIcons.circle_dashed),
    };
    if (label == null && score == null) return const SizedBox.shrink();
    final text = [
      if (score != null) score!.toStringAsFixed(0),
      ?label,
    ].join(' · ');
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 13, color: color),
        const SizedBox(width: 4),
        Text(text, style: _sat(13, color: color)),
      ],
    );
  }
}

/// Sticky bottom action area; content fades out behind it.
class ActionBar extends StatelessWidget {
  const ActionBar({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.background,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 14),
          child: Row(
            children: [
              for (var i = 0; i < children.length; i++) ...[
                if (i > 0) const SizedBox(width: 10),
                Expanded(child: children[i]),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// One ⋯ menu entry.
class MenuAction {
  const MenuAction(
    this.label,
    this.icon,
    this.onSelected, {
    this.destructive = false,
    this.dividerBefore = false,
  });

  final String label;
  final IconData icon;
  final VoidCallback onSelected;
  final bool destructive;
  final bool dividerBefore;
}

/// ⋯ overflow button: labelled actions with icons (mockup `.menu`).
class MoreMenu extends StatelessWidget {
  const MoreMenu({
    super.key,
    required this.actions,
    this.tooltip = 'More',
    this.filled = false,
    this.color,
  });

  final Color? color;

  /// Grey circle behind the dots, to sit beside [CircleButton]s.
  final bool filled;

  final List<MenuAction> actions;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<int>(
      tooltip: tooltip,
      style: filled
          ? IconButton.styleFrom(
              backgroundColor: AppColors.card,
              fixedSize: const Size.square(44),
              padding: EdgeInsets.zero,
            )
          : null,
      icon: Icon(
        LucideIcons.ellipsis_vertical,
        size: 20,
        color: color ?? AppColors.text,
      ),
      position: PopupMenuPosition.under,
      onSelected: (i) => actions[i].onSelected(),
      itemBuilder: (_) => [
        for (var i = 0; i < actions.length; i++) ...[
          if (actions[i].dividerBefore) const PopupMenuDivider(height: 9),
          PopupMenuItem<int>(
            value: i,
            height: 44,
            child: Row(
              children: [
                Icon(
                  actions[i].icon,
                  size: 18,
                  color: actions[i].destructive
                      ? AppColors.red
                      : AppColors.textMuted,
                ),
                const SizedBox(width: 12),
                Text(
                  actions[i].label,
                  style: _sat(
                    14,
                    color: actions[i].destructive
                        ? AppColors.red
                        : AppColors.text,
                    weight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

/// App-bar icon button with the mockup's 40px hit area.
class BarIcon extends StatelessWidget {
  const BarIcon({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.dot = false,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  final bool dot;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: tooltip,
      onPressed: onPressed,
      icon: Stack(
        clipBehavior: Clip.none,
        children: [
          Icon(icon, size: 20, color: AppColors.text),
          if (dot)
            Positioned(
              top: -1,
              right: -1,
              child: Container(
                width: 7,
                height: 7,
                decoration: BoxDecoration(
                  color: AppColors.red,
                  shape: BoxShape.circle,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Call and WhatsApp as pills, then email and maps as round buttons. Missing
/// details are skipped; with no phone number, email becomes the pill.
class ContactButtons extends StatelessWidget {
  const ContactButtons({
    super.key,
    this.phone = '',
    this.email = '',
    this.mapsUrl,
    this.onEmail,
  });

  final String phone;
  final String email;

  /// A Google Maps link; adds a Maps button that opens it in the Maps app.
  final String? mapsUrl;

  /// Opens the app's own composer; without it the phone's mail app opens.
  final VoidCallback? onEmail;

  @override
  Widget build(BuildContext context) {
    final tel = phone.replaceAll(RegExp(r'[^\d+]'), '');
    final mail = email.trim();
    void sendMail() =>
        onEmail != null ? onEmail!() : Native.openUrl('mailto:$mail');
    Widget pill(Widget Function(Widget child) button, IconData icon, String t) {
      return Expanded(
        child: button(
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Builder(
                  builder: (c) => Icon(
                    icon,
                    size: 18,
                    color: DefaultTextStyle.of(c).style.color,
                  ),
                ),
                const SizedBox(width: 8),
                Text(t),
              ],
            ),
          ),
        ),
      );
    }

    final buttons = [
      if (tel.isNotEmpty) ...[
        pill(
          (child) => AccentButton(
            height: 44,
            onPressed: () => Native.openUrl('tel:$tel'),
            child: child,
          ),
          LucideIcons.phone,
          'Call',
        ),
        pill(
          (child) => GhostButton(
            height: 44,
            onPressed: () =>
                Native.openUrl('https://wa.me/${tel.replaceAll('+', '')}'),
            child: child,
          ),
          LucideIcons.message_circle,
          'WhatsApp',
        ),
      ],
      if (mail.isNotEmpty)
        tel.isEmpty
            ? pill(
                (child) =>
                    AccentButton(height: 44, onPressed: sendMail, child: child),
                LucideIcons.mail,
                'Email',
              )
            : CircleButton(
                icon: LucideIcons.mail,
                tooltip: 'Email',
                onPressed: sendMail,
              ),
      if (mapsUrl != null)
        CircleButton(
          icon: LucideIcons.map_pin,
          tooltip: 'Open in Maps',
          onPressed: () => Native.openUrl(mapsUrl!),
        ),
    ];
    if (buttons.isEmpty) return const SizedBox.shrink();
    return Row(
      children: [
        for (final (i, b) in buttons.indexed) ...[
          if (i > 0) const SizedBox(width: 8),
          b,
        ],
      ],
    );
  }
}
