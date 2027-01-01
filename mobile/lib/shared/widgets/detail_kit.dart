import 'package:flutter/material.dart';

import '../../core/theme.dart';
import 'hub.dart';

/// Frame of a detail page: back arrow and actions stay put, the content
/// scrolls, the main action sits at the bottom.
class DetailPage extends StatelessWidget {
  const DetailPage({
    super.key,
    this.actions = const [],
    this.bottom,
    this.onRefresh,
    required this.children,
  });

  final List<Widget> actions;
  final Widget? bottom;
  final Future<void> Function()? onRefresh;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final list = ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.fromLTRB(
        20,
        10,
        20,
        32 + (bottom == null ? MediaQuery.paddingOf(context).bottom : 0),
      ),
      children: children,
    );
    return Scaffold(
      bottomNavigationBar: bottom,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 8, 0),
              child: Row(
                children: [const PageBack(), const Spacer(), ...actions],
              ),
            ),
            Expanded(
              child: onRefresh == null
                  ? list
                  : RefreshIndicator(onRefresh: onRefresh!, child: list),
            ),
          ],
        ),
      ),
    );
  }
}

/// The big thin title of a detail page. Long names wrap.
class DetailTitle extends StatelessWidget {
  const DetailTitle(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(
      text,
      style: AppText.display(
        TextStyle(color: AppColors.text, fontSize: 40, height: 1.04),
        tabular: false,
      ),
    ),
  );
}

/// A rounded panel: small label, then the words that matter.
class NoteCard extends StatelessWidget {
  const NoteCard({
    super.key,
    required this.label,
    required this.text,
    this.large = false,
  });

  final String label;
  final String text;
  final bool large;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: AppColors.card,
      borderRadius: BorderRadius.circular(26),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(color: AppColors.textMuted, fontSize: 13.5),
        ),
        const SizedBox(height: 6),
        SelectableText(
          text,
          style: large
              ? AppText.display(
                  TextStyle(color: AppColors.text, fontSize: 21, height: 1.22),
                  tabular: false,
                )
              : TextStyle(color: AppColors.text, fontSize: 15, height: 1.45),
        ),
      ],
    ),
  );
}

/// A fact in a [PairRow].
typedef PairFact = ({String label, String value, Color? color});

/// Two facts side by side with a hairline between: Price | Time.
class PairRow extends StatelessWidget {
  const PairRow(this.left, this.right, {super.key});

  final PairFact left;
  final PairFact right;

  @override
  Widget build(BuildContext context) {
    Widget fact(PairFact f) => Expanded(
      child: MergeSemantics(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              f.label,
              style: TextStyle(
                color: f.color ?? AppColors.textMuted,
                fontSize: 13.5,
              ),
            ),
            const SizedBox(height: 2),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(
                f.value,
                style: AppText.display(
                  TextStyle(color: AppColors.text, fontSize: 23),
                ),
              ),
            ),
          ],
        ),
      ),
    );
    return Container(
      margin: const EdgeInsets.only(top: 20),
      padding: const EdgeInsets.only(top: 15),
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.border)),
      ),
      child: IntrinsicHeight(
        child: Row(
          children: [
            fact(left),
            VerticalDivider(width: 41, color: AppColors.border),
            fact(right),
          ],
        ),
      ),
    );
  }
}

/// Steps down a line: filled dots are done, the white one is now.
class StepPath extends StatelessWidget {
  const StepPath({super.key, required this.steps, required this.current});

  /// Step names, with an optional second line.
  final List<(String, String?)> steps;

  /// Index of the open step; everything before it is done. Use
  /// `steps.length` when all are done.
  final int current;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (final (i, s) in steps.indexed)
        MergeSemantics(
          child: Semantics(
            label: i < current
                ? 'Done'
                : i == current
                ? 'Now'
                : 'Later',
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  SizedBox(
                    width: 30,
                    child: CustomPaint(
                      painter: _PathPainter(
                        done: i < current,
                        now: i == current,
                        last: i == steps.length - 1,
                      ),
                    ),
                  ),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 9),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            s.$1,
                            style: TextStyle(
                              color: i < current
                                  ? AppColors.textMuted
                                  : i == current
                                  ? AppColors.text
                                  : AppColors.textFaint,
                              fontSize: 16,
                              height: 1.35,
                              fontWeight: i == current
                                  ? FontWeight.w500
                                  : FontWeight.w400,
                            ),
                          ),
                          if (s.$2 case final detail? when detail.isNotEmpty)
                            Text(
                              detail,
                              style: TextStyle(
                                color: AppColors.textFaint,
                                fontSize: 13.5,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
    ],
  );
}

class _PathPainter extends CustomPainter {
  const _PathPainter({
    required this.done,
    required this.now,
    required this.last,
  });

  final bool done;
  final bool now;
  final bool last;

  @override
  void paint(Canvas canvas, Size size) {
    const c = Offset(9, 20);
    if (!last) {
      canvas.drawLine(
        c,
        Offset(c.dx, size.height + 20),
        Paint()
          ..color = AppColors.overlay
          ..strokeWidth = 1.5,
      );
    }
    if (now) {
      canvas.drawCircle(c, 11.5, Paint()..color = const Color(0x26FFFFFF));
      canvas.drawCircle(c, 6.5, Paint()..color = AppColors.accent);
    } else if (done) {
      canvas.drawCircle(c, 6.5, Paint()..color = AppColors.textMuted);
    } else {
      canvas.drawCircle(c, 6.5, Paint()..color = AppColors.background);
      canvas.drawCircle(
        c,
        5.75,
        Paint()
          ..color = AppColors.textFaint
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5,
      );
    }
  }

  @override
  bool shouldRepaint(_PathPainter old) =>
      old.done != done || old.now != now || old.last != last;
}
