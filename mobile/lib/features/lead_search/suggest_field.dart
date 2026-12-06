import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../shared/widgets/form_kit.dart';

/// Text field with suggestions. Asks [fetch] only after 2+ letters and a
/// 200 ms pause. Free text is always kept as typed; picking a suggestion
/// sets the field to its label.
class SuggestField extends StatefulWidget {
  const SuggestField({
    super.key,
    required this.controller,
    required this.label,
    required this.hint,
    required this.fetch,
    this.icon,
    this.debounce = const Duration(milliseconds: 200),
  });

  final TextEditingController controller;
  final String label;
  final String hint;
  final Future<List<String>> Function(String query) fetch;
  final Duration debounce;

  /// Leading icon in the field and in each suggestion row.
  final IconData? icon;

  @override
  State<SuggestField> createState() => _SuggestFieldState();
}

class _SuggestFieldState extends State<SuggestField> {
  final _focus = FocusNode();
  Timer? _timer;
  Completer<Iterable<String>>? _pending;

  /// Query of the lookup in [_pending].
  String? _pendingQuery;

  /// Label of the suggestion just picked. Writing it back to the field must
  /// not reopen the list or send another lookup.
  String? _picked;

  /// Settles the previous lookup with no options so a superseded query
  /// never leaves its future hanging.
  void _release() {
    final p = _pending;
    if (p != null && !p.isCompleted) p.complete(const <String>[]);
    _pending = null;
    _pendingQuery = null;
  }

  Future<Iterable<String>> _options(TextEditingValue value) {
    final q = value.text.trim();
    // A keyboard sends a second update with the same text (composing or
    // selection change). RawAutocomplete keeps only the first call's result,
    // so that lookup must keep running instead of being released empty.
    // A finished lookup is reused too, so a cursor move sends no new request.
    final p = _pending;
    if (p != null && q == _pendingQuery) return p.future;

    _timer?.cancel();
    _release();
    if (q == _picked) return Future.value(const <String>[]);
    _picked = null;
    if (q.length < 2) return Future.value(const <String>[]);

    final done = Completer<Iterable<String>>();
    _pending = done;
    _pendingQuery = q;
    _timer = Timer(widget.debounce, () async {
      try {
        final rows = await widget.fetch(q);
        if (!done.isCompleted) done.complete(rows);
      } catch (_) {
        if (!done.isCompleted) done.complete(const <String>[]);
      }
    });
    return done.future;
  }

  @override
  void dispose() {
    _timer?.cancel();
    _release();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return RawAutocomplete<String>(
      textEditingController: widget.controller,
      focusNode: _focus,
      optionsBuilder: _options,
      displayStringForOption: (s) => s,
      fieldViewBuilder: (context, controller, focusNode, onSubmit) {
        return LabeledField(
          label: widget.label,
          child: TextField(
            controller: controller,
            focusNode: focusNode,
            textInputAction: TextInputAction.next,
            onSubmitted: (_) => onSubmit(),
            decoration: InputDecoration(
              hintText: widget.hint,
              prefixIcon: widget.icon == null
                  ? null
                  : Icon(widget.icon, size: 18),
            ),
          ),
        );
      },
      optionsViewBuilder: (context, onSelected, options) {
        return Align(
          alignment: Alignment.topLeft,
          child: Material(
            elevation: 6,
            shadowColor: const Color(0x33101828),
            color: AppColors.card,
            borderRadius: BorderRadius.circular(AppRadius.lg),
            clipBehavior: Clip.antiAlias,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 240),
              child: ListView.builder(
                padding: EdgeInsets.zero,
                shrinkWrap: true,
                itemCount: options.length,
                itemBuilder: (context, i) {
                  final option = options.elementAt(i);
                  return ListTile(
                    dense: true,
                    leading: widget.icon == null
                        ? null
                        : Icon(widget.icon, size: 18, color: AppColors.accent),
                    title: Text(
                      option,
                      style: TextStyle(
                        color: AppColors.text,
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                    onTap: () {
                      _picked = option;
                      onSelected(option);
                      // RawAutocomplete hides its options when focus leaves the field.
                      _focus.unfocus();
                    },
                  );
                },
              ),
            ),
          ),
        );
      },
    );
  }
}
