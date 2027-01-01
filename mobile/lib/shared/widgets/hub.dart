import 'package:flutter/material.dart';

import '../../core/theme.dart';
import 'filter_bar.dart';
import 'list_kit.dart';

/// Space a tab's content leaves for the floating navigation.
const navSpace = 130.0;

/// A tab with two or three segments, e.g. Money: Invoices and Proposals. Each
/// segment builds on first visit and then keeps its state.
class Hub extends StatefulWidget {
  const Hub({
    super.key,
    required this.title,
    required this.segment,
    required this.labels,
    required this.children,
  });

  final String title;
  final ValueNotifier<int> segment;
  final List<String> labels;
  final List<Widget> children;

  @override
  State<Hub> createState() => _HubState();
}

class _HubState extends State<Hub> with SingleTickerProviderStateMixin {
  late final _reveal = AnimationController(
    vsync: this,
    duration: AppMotion.pop,
    value: 1,
  );
  late final Set<int> _visited = {_index};

  int get _index => widget.segment.value.clamp(0, widget.children.length - 1);

  @override
  void initState() {
    super.initState();
    widget.segment.addListener(_onSegment);
  }

  void _onSegment() {
    setState(() => _visited.add(_index));
    if (!AppMotion.reduce(context)) _reveal.forward(from: 0);
  }

  @override
  void dispose() {
    widget.segment.removeListener(_onSegment);
    _reveal.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => HubScope(
    title: widget.title,
    labels: widget.labels,
    index: _index,
    onSelect: (i) => widget.segment.value = i,
    reveal: CurvedAnimation(parent: _reveal, curve: AppMotion.out),
    child: IndexedStack(
      index: _index,
      children: [
        for (var i = 0; i < widget.children.length; i++)
          _visited.contains(i) ? widget.children[i] : const SizedBox.shrink(),
      ],
    ),
  );
}

/// Gives a segment's screen the tab's title and the segment control, so both
/// scroll away with its content. Every segment draws the same control from the
/// same value, so the white pill glides through a switch.
class HubScope extends InheritedWidget {
  const HubScope({
    super.key,
    required this.title,
    required this.labels,
    required this.index,
    required this.onSelect,
    required this.reveal,
    required super.child,
  });

  final String title;
  final List<String> labels;
  final int index;
  final ValueChanged<int> onSelect;
  final Animation<double> reveal;

  static HubScope? of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<HubScope>();

  @override
  bool updateShouldNotify(HubScope old) =>
      old.index != index || old.title != title || old.labels != labels;
}

/// Top of a screen: the big title with round buttons, then the segments when
/// the screen sits in a [Hub]. A pushed screen gets a back button instead.
class PageHead extends StatelessWidget {
  const PageHead({super.key, required this.title, this.actions = const []});

  final String title;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final hub = HubScope.of(context);
    final canPop = hub == null && Navigator.of(context).canPop();
    final buttons = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final a in actions) ...[const SizedBox(width: 6), a],
      ],
    );
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (canPop) ...[
            Row(children: [const PageBack(), const Spacer(), buttons]),
            const SizedBox(height: 14),
            ScreenTitle(title),
          ] else
            ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Row(
                children: [
                  Expanded(child: ScreenTitle(hub?.title ?? title)),
                  buttons,
                ],
              ),
            ),
          if (hub != null) ...[
            const SizedBox(height: 18),
            SegmentedPicker(
              options: [
                for (var i = 0; i < hub.labels.length; i++)
                  MapEntry('$i', hub.labels[i]),
              ],
              value: '${hub.index}',
              onChanged: (v) => hub.onSelect(int.parse(v)),
            ),
          ],
        ],
      ),
    );
  }
}

/// Back arrow, lined up with the page's text.
class PageBack extends StatelessWidget {
  const PageBack({super.key, this.color, this.onPressed});

  final Color? color;

  /// Replaces going back, e.g. to an earlier step of the same page.
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Transform.translate(
    offset: const Offset(-12, 0),
    child: BackButton(
      onPressed: onPressed,
      color: color ?? AppColors.text,
      style: const ButtonStyle(iconSize: WidgetStatePropertyAll(24)),
    ),
  );
}

/// Content below a [PageHead]: fades up and in when its segment is chosen.
class HubReveal extends StatelessWidget {
  const HubReveal({super.key, required this.sliver});

  final Widget sliver;

  @override
  Widget build(BuildContext context) {
    final reveal = HubScope.of(context)?.reveal;
    return reveal == null
        ? sliver
        : SliverFadeTransition(opacity: reveal, sliver: sliver);
  }
}
