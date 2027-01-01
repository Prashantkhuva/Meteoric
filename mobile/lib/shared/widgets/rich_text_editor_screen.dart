import 'package:flutter/material.dart';

import '../../core/theme.dart';
import 'common.dart';
import 'form_kit.dart';
import 'rich_text_editor.dart';

/// Full-screen wrapper around [InlineRichEditor] with Save/Close chrome.
///
/// Accepts any supported [initialContent] shape (HTML string, TipTap JSON,
/// null) and returns the edited content in [outputFormat] via [onSave]:
///   - 'html' → HTML string (email bodies)
///   - 'json' → TipTap JSON doc map (proposal content)
class RichTextEditorScreen extends StatefulWidget {
  const RichTextEditorScreen({
    super.key,
    this.initialContent,
    required this.onSave,
    this.outputFormat = 'json',
    this.title = 'Content editor',
  });

  final dynamic initialContent;
  final ValueChanged<dynamic> onSave;

  /// 'json' (TipTap doc, proposals) or 'html' (email bodies).
  final String outputFormat;
  final String title;

  @override
  State<RichTextEditorScreen> createState() => _RichTextEditorScreenState();
}

class _RichTextEditorScreenState extends State<RichTextEditorScreen> {
  late dynamic _value = widget.initialContent;
  bool _changed = false;

  void _save() {
    widget.onSave(_value);
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_changed,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (await confirmDiscard(context) && context.mounted) {
          Navigator.of(context).pop();
        }
      },
      child: AppScaffold(
        title: widget.title,
        actions: [
          AccentButton(height: 44, onPressed: _save, child: const Text('Done')),
          const SizedBox(width: 12),
        ],
        body: InlineRichEditor(
          initialContent: widget.initialContent,
          onChanged: (value) {
            _value = value;
            if (!_changed) setState(() => _changed = true);
          },
          outputFormat: widget.outputFormat,
          placeholder: 'Write something…',
          toolbarAtBottom: true,
        ),
      ),
    );
  }
}
