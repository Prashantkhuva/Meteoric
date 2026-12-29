import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/native.dart';
import '../../core/theme.dart';
import 'rolling_number.dart';

/// Building blocks shared by list and detail screens, matching the
/// redesign mockup (mobile/design/admin-redesign.html).

TextStyle _sat(
  double size, {
  Color? color,
  FontWeight weight = FontWeight.w500,
  double? height,
}) => TextStyle(
  fontFamily: 'Satoshi',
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
              TextStyle(
                color: AppColors.text,
                fontSize: 26,
                fontWeight: FontWeight.w600,
                letterSpacing: -0.3,
              ),
              tabular: false,
            ),
          ),
        ),
        if (count != null) ...[
          const SizedBox(width: 8),
          RollingNumber(
            '$count',
            style: _sat(
              13.5,
              color: AppColors.textMuted,
              weight: FontWeight.w700,
            ),
          ),
        ],
      ],
    );
  }
}

/// Search input: 44 tall, card fill, leading search icon, clear button.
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
        height: 44,
        child: TextField(
          controller: controller,
          focusNode: focusNode,
          autofocus: autofocus,
          onChanged: onChanged,
          onSubmitted: onSubmitted,
          textInputAction: TextInputAction.search,
          style: _sat(14),
          decoration: InputDecoration(
            hintText: hint,
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(vertical: 12),
            prefixIcon: Icon(
              LucideIcons.search,
              size: 18,
              color: AppColors.textFaint,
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

/// Horizontally scrolling chip row with 16px side padding.
class ChipRow extends StatelessWidget {
  const ChipRow({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 34,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: children.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (_, i) => children[i],
      ),
    );
  }
}

/// Filter chip: outlined, dark fill when selected, optional icon and count.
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
    final fg = selected ? Colors.white : AppColors.text;
    return Semantics(
      button: true,
      selected: selected,
      label: count == null ? label : '$label, $count',
      excludeSemantics: true,
      child: Material(
        color: selected ? AppColors.text : AppColors.card,
        shape: StadiumBorder(
          side: BorderSide(color: selected ? AppColors.text : AppColors.border),
        ),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: onTap == null
              ? null
              : () {
                  Haptic.tap();
                  onTap!();
                },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 13),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icon != null) ...[
                  Icon(icon, size: 15, color: fg),
                  const SizedBox(width: 6),
                ],
                Text(
                  label,
                  style: _sat(13, color: fg, weight: FontWeight.w700),
                ),
                if (count != null) ...[
                  const SizedBox(width: 6),
                  Text(
                    '$count',
                    style: _sat(
                      11.5,
                      color: selected
                          ? Colors.white.withValues(alpha: 0.6)
                          : AppColors.textFaint,
                      weight: FontWeight.w700,
                    ),
                  ),
                ],
                if (badge) ...[
                  const SizedBox(width: 6),
                  Container(
                    width: 6,
                    height: 6,
                    decoration: BoxDecoration(
                      color: selected ? Colors.white : AppColors.accent,
                      shape: BoxShape.circle,
                    ),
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

/// Section heading with an optional trailing link ("See all").
class SectionHead extends StatelessWidget {
  const SectionHead(
    this.title, {
    super.key,
    this.action,
    this.onAction,
    this.padding = const EdgeInsets.fromLTRB(2, 22, 2, 10),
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
              style: _sat(15, weight: FontWeight.w700),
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
                    13,
                    color: AppColors.accent,
                    weight: FontWeight.w700,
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
  const Avatar(this.name, {super.key, this.size = 36});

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
            weight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}

/// Rounded square icon tile (36, radius 11), tinted by [color].
class IconTile extends StatelessWidget {
  const IconTile(this.icon, {super.key, this.color, this.size = 36});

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
        borderRadius: BorderRadius.circular(size * 0.3),
      ),
      child: Icon(icon, size: size * 0.5, color: c),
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
        color: selected ? AppColors.tint : Colors.transparent,
        child: InkWell(
          onTap: onTap,
          onLongPress: onLongPress,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              children: [
                if (leading != null) ...[leading!, const SizedBox(width: 12)],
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
                          14.5,
                          color: titleColor,
                          weight: FontWeight.w700,
                        ),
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
                          style: _sat(12.5, color: AppColors.textMuted),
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
            ? Text(caption!, style: _sat(11.5, color: AppColors.textMuted))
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

/// Card that groups rows with hairline dividers (non-scrolling).
class ListGroup extends StatelessWidget {
  const ListGroup({super.key, required this.children, this.flat = false});

  final List<Widget> children;

  /// No shadow — for groups inside sheets.
  final bool flat;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: flat
          ? BoxDecoration(
              color: AppColors.card,
              borderRadius: AppRadius.xlAll,
              border: Border.all(color: AppColors.border),
            )
          : AppElevation.card,
      child: ClipRRect(
        borderRadius: AppRadius.xlAll,
        child: Column(
          children: [
            for (var i = 0; i < children.length; i++) ...[
              if (i > 0) Divider(height: 1, color: AppColors.borderSoft),
              children[i],
            ],
          ],
        ),
      ),
    );
  }
}

/// Scrollable list of rows inside one card, for long or paginated lists.
/// Uses slivers so the card grows with its rows and scrolls with the page.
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
    return DecoratedSliver(
      decoration: AppElevation.card,
      sliver: SliverList.separated(
        itemCount: itemCount,
        separatorBuilder: (_, _) =>
            Divider(height: 1, color: AppColors.borderSoft),
        itemBuilder: (context, i) {
          final child = itemBuilder(context, i);
          // Clip only the ends so ripples stay inside the rounded corners.
          if (i == 0 || i == itemCount - 1) {
            return ClipRRect(
              borderRadius: BorderRadius.vertical(
                top: i == 0 ? const Radius.circular(AppRadius.xl) : Radius.zero,
                bottom: i == itemCount - 1
                    ? const Radius.circular(AppRadius.xl)
                    : Radius.zero,
              ),
              child: child,
            );
          }
          return child;
        },
      ),
    );
  }
}

/// Label / value rows in a card (mockup `KV`). Values are bold, right-aligned.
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
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(k, style: _sat(14, color: AppColors.textMuted)),
                  const SizedBox(height: 4),
                  SelectableText(v, style: _sat(14, height: 1.45)),
                ],
              ),
            )
          else
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(k, style: _sat(14, color: AppColors.textMuted)),
                  const SizedBox(width: 16),
                  Expanded(
                    child: SelectableText(
                      v,
                      textAlign: TextAlign.right,
                      style: _sat(14, weight: FontWeight.w700, height: 1.35),
                    ),
                  ),
                ],
              ),
            ),
      ],
    );
  }
}

/// Custom checkbox (mockup `.check`): 22px, radius 7.
class CheckMark extends StatelessWidget {
  const CheckMark({super.key, required this.checked});

  final bool checked;

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: AppMotion.fast,
      width: 22,
      height: 22,
      decoration: BoxDecoration(
        color: checked ? AppColors.accent : Colors.transparent,
        borderRadius: BorderRadius.circular(7),
        border: Border.all(
          color: checked ? AppColors.accent : AppColors.textFaint,
          width: 1.5,
        ),
      ),
      child: checked
          ? const Icon(LucideIcons.check, size: 14, color: Colors.white)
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
      'cold' => ('Cold', AppColors.sky, LucideIcons.snowflake),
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
        Text(
          text,
          style: _sat(11.5, color: color, weight: FontWeight.w700),
        ),
      ],
    );
  }
}

/// Sticky bottom action area (mockup `.actionbar`).
class ActionBar extends StatelessWidget {
  const ActionBar({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.card,
        border: Border(top: BorderSide(color: AppColors.border)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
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
  const MoreMenu({super.key, required this.actions, this.tooltip = 'More'});

  final List<MenuAction> actions;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<int>(
      tooltip: tooltip,
      icon: Icon(
        LucideIcons.ellipsis_vertical,
        size: 20,
        color: AppColors.text,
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
                    weight: FontWeight.w600,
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

/// Call / Email / WhatsApp buttons for a contact. Hidden pieces skip.
class ContactButtons extends StatelessWidget {
  const ContactButtons({
    super.key,
    this.phone = '',
    this.email = '',
    this.mapsUrl,
  });

  final String phone;
  final String email;

  /// A Google Maps link; adds a Maps button that opens it in the Maps app.
  final String? mapsUrl;

  @override
  Widget build(BuildContext context) {
    final tel = phone.replaceAll(RegExp(r'[^\d+]'), '');
    final wa = tel.replaceAll('+', '');
    final mail = email.trim();
    final buttons = [
      if (tel.isNotEmpty) _button('Call', LucideIcons.phone, 'tel:$tel'),
      if (mail.isNotEmpty) _button('Email', LucideIcons.mail, 'mailto:$mail'),
      if (wa.isNotEmpty)
        _button('WhatsApp', LucideIcons.message_circle, 'https://wa.me/$wa'),
      if (mapsUrl != null) _button('Maps', LucideIcons.map_pin, mapsUrl!),
    ];
    if (buttons.isEmpty) return const SizedBox.shrink();
    return Row(
      children: [
        for (var i = 0; i < buttons.length; i++) ...[
          if (i > 0) const SizedBox(width: 10),
          buttons[i],
        ],
      ],
    );
  }

  Widget _button(String label, IconData icon, String url) {
    return Expanded(
      child: SizedBox(
        height: 46,
        child: TextButton(
          onPressed: () => Native.openUrl(url),
          style: TextButton.styleFrom(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            backgroundColor: AppColors.accentSoft,
            foregroundColor: AppColors.accent,
            shape: RoundedRectangleBorder(borderRadius: AppRadius.inputAll),
            textStyle: const TextStyle(
              fontFamily: 'Satoshi',
              fontSize: 14,
              fontWeight: FontWeight.w700,
            ),
          ),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 17),
                const SizedBox(width: 6),
                Text(label),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
