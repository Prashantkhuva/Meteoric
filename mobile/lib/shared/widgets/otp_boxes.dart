import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme.dart';

/// Six code boxes over one hidden field, so paste and SMS autofill still work.
///
/// A digit drops in with an overshoot, the next box is outlined, and once all
/// six are in the gaps close and the boxes run together into one green bar.
class OtpBoxes extends StatefulWidget {
  const OtpBoxes({
    super.key,
    required this.controller,
    this.enabled = true,
    this.onCompleted,
  });

  static const int length = 6;

  final TextEditingController controller;
  final bool enabled;
  final ValueChanged<String>? onCompleted;

  @override
  State<OtpBoxes> createState() => _OtpBoxesState();
}

class _OtpBoxesState extends State<OtpBoxes> {
  static const double _gap = 8;
  static const double _height = 56;
  static const double _radius = 14;

  final FocusNode _focus = FocusNode();
  String _digits = '';

  @override
  void initState() {
    super.initState();
    _digits = _clean(widget.controller.text);
    widget.controller.addListener(_changed);
    _focus.addListener(_rebuild);
  }

  @override
  void didUpdateWidget(covariant OtpBoxes old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      old.controller.removeListener(_changed);
      widget.controller.addListener(_changed);
      _changed();
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(_changed);
    _focus.removeListener(_rebuild);
    _focus.dispose();
    super.dispose();
  }

  static String _clean(String text) {
    final digits = text.replaceAll(RegExp(r'\D'), '');
    return digits.length > OtpBoxes.length
        ? digits.substring(0, OtpBoxes.length)
        : digits;
  }

  void _rebuild() => setState(() {});

  void _changed() {
    final clean = _clean(widget.controller.text);
    if (clean != widget.controller.text) {
      widget.controller.value = TextEditingValue(
        text: clean,
        selection: TextSelection.collapsed(offset: clean.length),
      );
      return;
    }
    final was = _digits;
    setState(() => _digits = clean);
    if (clean.length == OtpBoxes.length && was.length != OtpBoxes.length) {
      widget.onCompleted?.call(clean);
    }
  }

  @override
  Widget build(BuildContext context) {
    final reduce = MediaQuery.disableAnimationsOf(context);
    final full = _digits.length == OtpBoxes.length;
    final next = _digits.length.clamp(0, OtpBoxes.length - 1);

    return Semantics(
      label: '${_digits.length} of ${OtpBoxes.length} digits entered',
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: widget.enabled ? _focus.requestFocus : null,
        child: LayoutBuilder(
          builder: (context, constraints) {
            final boxWidth = ((constraints.maxWidth - _gap * 5) / 6)
                .clamp(0.0, 48.0)
                .toDouble();
            return SizedBox(
              height: _height,
              child: Stack(
                children: [
                  TweenAnimationBuilder<double>(
                    tween: Tween(begin: 0, end: full ? 1 : 0),
                    duration: reduce
                        ? Duration.zero
                        : const Duration(milliseconds: 420),
                    curve: Curves.easeOutBack,
                    builder: (context, join, _) {
                      final j = join.clamp(0.0, 1.0);
                      return Center(
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            for (var i = 0; i < OtpBoxes.length; i++) ...[
                              if (i > 0) SizedBox(width: _gap * (1 - j)),
                              _box(i, boxWidth, j, next, reduce),
                            ],
                          ],
                        ),
                      );
                    },
                  ),
                  // The real field: transparent, on top, takes the taps and the keystrokes.
                  Positioned.fill(
                    child: Opacity(
                      opacity: 0,
                      child: TextField(
                        controller: widget.controller,
                        focusNode: _focus,
                        enabled: widget.enabled,
                        autofocus: true,
                        showCursor: false,
                        keyboardType: TextInputType.number,
                        autofillHints: const [AutofillHints.oneTimeCode],
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                          LengthLimitingTextInputFormatter(OtpBoxes.length),
                        ],
                        decoration: const InputDecoration(
                          border: InputBorder.none,
                          counterText: '',
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _box(int i, double width, double join, int next, bool reduce) {
    final digit = i < _digits.length ? _digits[i] : '';
    final active = _focus.hasFocus && widget.enabled && i == next && !_isFull;
    // Inner corners square off as the boxes join; outer corners stay round.
    final round = _radius * (1 - join);
    final radius = BorderRadius.only(
      topLeft: Radius.circular(i == 0 ? _radius : round),
      bottomLeft: Radius.circular(i == 0 ? _radius : round),
      topRight: Radius.circular(i == OtpBoxes.length - 1 ? _radius : round),
      bottomRight: Radius.circular(i == OtpBoxes.length - 1 ? _radius : round),
    );
    final fill = Color.lerp(AppColors.inputFill, AppColors.emerald, join)!;
    final edge = active
        ? AppColors.accent
        : Color.lerp(AppColors.borderSoft, AppColors.emerald, join)!;

    return AnimatedContainer(
      duration: reduce ? Duration.zero : const Duration(milliseconds: 150),
      width: width,
      height: _height,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: fill,
        borderRadius: radius,
        border: Border.all(color: edge, width: active ? 2 : 1),
      ),
      child: digit.isEmpty
          ? null
          : _Pop(
              key: ValueKey('$i:$digit'),
              reduce: reduce,
              child: Text(
                digit,
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                  color: Color.lerp(AppColors.text, AppColors.onAccent, join),
                ),
              ),
            ),
    );
  }

  bool get _isFull => _digits.length == OtpBoxes.length;
}

/// A digit drops in from above, overshoots a little, then settles.
class _Pop extends StatelessWidget {
  const _Pop({super.key, required this.child, required this.reduce});

  final Widget child;
  final bool reduce;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: reduce ? 1 : 0, end: 1),
      duration: reduce ? Duration.zero : const Duration(milliseconds: 460),
      curve: Curves.easeOutBack,
      child: child,
      builder: (context, t, child) {
        return Opacity(
          opacity: t.clamp(0.0, 1.0),
          child: Transform.translate(
            offset: Offset(0, (1 - t) * -12),
            child: Transform.scale(scale: 0.85 + 0.15 * t, child: child),
          ),
        );
      },
    );
  }
}
