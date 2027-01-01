import 'package:flutter/material.dart';

import '../../core/theme.dart';

/// Loading placeholders. One band of light sweeps across all blocks under a
/// [SkeletonLoader] together, so the page reads as one surface.
class SkeletonLoader extends StatefulWidget {
  const SkeletonLoader({super.key, required this.child});

  final Widget child;

  @override
  State<SkeletonLoader> createState() => _SkeletonLoaderState();
}

class _SkeletonLoaderState extends State<SkeletonLoader>
    with SingleTickerProviderStateMixin {
  late final AnimationController _sweep = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1600),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (AppMotion.reduce(context)) {
      _sweep.stop();
    } else if (!_sweep.isAnimating) {
      _sweep.repeat();
    }
  }

  @override
  void dispose() {
    _sweep.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Loading',
    child: ExcludeSemantics(
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _sweep,
          builder: (context, child) => ShaderMask(
            blendMode: BlendMode.srcATop,
            shaderCallback: (rect) => LinearGradient(
              begin: const Alignment(-1, -0.25),
              end: const Alignment(1, 0.25),
              colors: [
                AppColors.shimmerBase,
                AppColors.shimmerHighlight,
                AppColors.shimmerBase,
              ],
              stops: const [0.35, 0.5, 0.65],
              transform: _Slide(_sweep.value * 2.4 - 1.2),
            ).createShader(rect),
            child: child,
          ),
          child: widget.child,
        ),
      ),
    ),
  );
}

class _Slide extends GradientTransform {
  const _Slide(this.by);

  final double by;

  @override
  Matrix4 transform(Rect bounds, {TextDirection? textDirection}) =>
      Matrix4.translationValues(bounds.width * by, 0, 0);
}

/// A single skeleton block.
class SkeletonBlock extends StatelessWidget {
  const SkeletonBlock({
    super.key,
    this.width,
    this.height = 12,
    this.borderRadius,
  });

  final double? width;
  final double height;
  final BorderRadius? borderRadius;

  @override
  Widget build(BuildContext context) => Container(
    width: width,
    height: height,
    decoration: BoxDecoration(
      color: AppColors.shimmerBase,
      borderRadius: borderRadius ?? AppRadius.smAll,
    ),
  );
}

/// Circle skeleton (avatar, icon placeholder).
class SkeletonCircle extends StatelessWidget {
  const SkeletonCircle({super.key, this.size = 42});

  final double size;

  @override
  Widget build(BuildContext context) => SkeletonBlock(
    width: size,
    height: size,
    borderRadius: BorderRadius.circular(size / 2),
  );
}

/// Skeleton of one list row: avatar, two lines, a short end.
class SkeletonListCard extends StatelessWidget {
  const SkeletonListCard({super.key, this.index = 0});

  /// Varies the line lengths so rows do not look stamped.
  final int index;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 15),
    child: Row(
      children: [
        const SkeletonCircle(),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              FractionallySizedBox(
                widthFactor: const [0.62, 0.48, 0.7, 0.55][index % 4],
                child: const SkeletonBlock(height: 15),
              ),
              const SizedBox(height: 9),
              FractionallySizedBox(
                widthFactor: const [0.44, 0.6, 0.38, 0.5][index % 4],
                child: const SkeletonBlock(height: 12),
              ),
            ],
          ),
        ),
        const SizedBox(width: 14),
        const SkeletonBlock(width: 56, height: 13),
      ],
    ),
  );
}

/// Skeleton rows, shaped like the real list rows.
class SkeletonList extends StatelessWidget {
  const SkeletonList({super.key, this.count = 7});

  final int count;

  @override
  Widget build(BuildContext context) => SkeletonLoader(
    child: SingleChildScrollView(
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
      child: Column(
        children: [for (var i = 0; i < count; i++) SkeletonListCard(index: i)],
      ),
    ),
  );
}

/// The same rows inside a page that scrolls and pads by itself.
class SkeletonRows extends StatelessWidget {
  const SkeletonRows({super.key, this.count = 7});

  final int count;

  @override
  Widget build(BuildContext context) => SkeletonLoader(
    child: Column(
      children: [for (var i = 0; i < count; i++) SkeletonListCard(index: i)],
    ),
  );
}

/// Skeleton for a detail screen: big title, a number, then rows.
class SkeletonDetail extends StatelessWidget {
  const SkeletonDetail({super.key});

  @override
  Widget build(BuildContext context) => SkeletonLoader(
    child: SingleChildScrollView(
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SkeletonBlock(width: 220, height: 36),
          const SizedBox(height: 12),
          const SkeletonBlock(width: 140, height: 14),
          const SizedBox(height: 26),
          SkeletonBlock(height: 132, borderRadius: AppRadius.xlAll),
          const SizedBox(height: 26),
          for (final w in const [90.0, 120.0, 70.0, 104.0, 84.0])
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 15),
              child: Row(
                children: [
                  SkeletonBlock(width: w, height: 14),
                  const Spacer(),
                  SkeletonBlock(width: 200 - w, height: 14),
                ],
              ),
            ),
        ],
      ),
    ),
  );
}

/// Skeleton of Home: the money arc, the switch, two amounts and the rail.
class SkeletonDashboard extends StatelessWidget {
  const SkeletonDashboard({super.key});

  @override
  Widget build(BuildContext context) => SkeletonLoader(
    child: ListView(
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
      children: [
        const Row(
          children: [
            SkeletonCircle(size: 44),
            SizedBox(width: 12),
            SkeletonBlock(width: 150, height: 16),
            Spacer(),
            SkeletonCircle(size: 44),
            SizedBox(width: 8),
            SkeletonCircle(size: 44),
          ],
        ),
        const SizedBox(height: 26),
        AspectRatio(
          aspectRatio: 350 / 176,
          child: CustomPaint(painter: _ArcSkeletonPainter()),
        ),
        const SizedBox(height: 22),
        SkeletonBlock(height: 50, borderRadius: AppRadius.pillAll),
        const SizedBox(height: 26),
        const Row(
          children: [
            Expanded(child: SkeletonBlock(height: 44)),
            SizedBox(width: 20),
            Expanded(child: SkeletonBlock(height: 44)),
          ],
        ),
        const SizedBox(height: 34),
        const Align(
          alignment: Alignment.centerLeft,
          child: SkeletonBlock(width: 96, height: 17),
        ),
        const SizedBox(height: 14),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          physics: const NeverScrollableScrollPhysics(),
          child: Row(
            children: [
              for (var i = 0; i < 2; i++)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: SkeletonBlock(
                    width: 252,
                    height: 172,
                    borderRadius: BorderRadius.circular(26),
                  ),
                ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _ArcSkeletonPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final r = size.width / 2 - 8.5;
    canvas.drawArc(
      Rect.fromCircle(center: Offset(size.width / 2, r + 8.5), radius: r),
      3.14159,
      3.14159,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 17
        ..color = AppColors.shimmerBase,
    );
  }

  @override
  bool shouldRepaint(_ArcSkeletonPainter old) => false;
}
