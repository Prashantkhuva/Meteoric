import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';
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

  void _save() {
    widget.onSave(_value);
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.card,
      appBar: AppBar(
        backgroundColor: AppColors.card,
        title: Text(widget.title),
        leading: IconButton(
          tooltip: 'Close without saving',
          icon: Icon(LucideIcons.x, size: 20, color: AppColors.text),
          onPressed: () => Navigator.of(context).pop(),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FilledButton(
              onPressed: _save,
              style: FilledButton.styleFrom(
                minimumSize: const Size(64, 36),
                padding: const EdgeInsets.symmetric(horizontal: 16),
              ),
              child: const Text('Done'),
            ),
          ),
        ],
      ),
      body: InlineRichEditor(
        initialContent: widget.initialContent,
        onChanged: (value) => _value = value,
        outputFormat: widget.outputFormat,
        placeholder: 'Write something…',
        toolbarAtBottom: true,
      ),
    );
  }
}
