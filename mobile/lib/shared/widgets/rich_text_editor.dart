import 'package:dart_quill_delta/dart_quill_delta.dart';
import 'package:flutter/material.dart';
import 'package:flutter_quill/flutter_quill.dart';

import '../../core/theme.dart';
import '../editor/format_converter.dart';

/// Embeddable rich text editor — compact toolbar + editor in a bordered
/// container that lives inline on the current screen (no navigation).
///
/// Accepts any supported [initialContent] shape (HTML string, TipTap JSON,
/// null) and reports the live value via [onChanged] in [outputFormat]:
///   - 'html' → HTML string (email bodies)
///   - 'json' → TipTap JSON doc map (proposal content); null when blank
class InlineRichEditor extends StatefulWidget {
  const InlineRichEditor({
    super.key,
    this.initialContent,
    required this.onChanged,
    this.outputFormat = 'json',
    this.placeholder = 'Write something...',
    this.minHeight = 160,
    this.autoGrow = false,
    this.toolbarAtBottom = false,
  });

  final dynamic initialContent;
  final ValueChanged<dynamic> onChanged;

  /// 'json' (TipTap doc, proposals) or 'html' (email bodies).
  final String outputFormat;
  final String placeholder;
  final double minHeight;

  /// When true the editor grows with its content and relies on an ancestor
  /// scrollable (e.g. a form [ListView]) for scrolling.
  final bool autoGrow;

  /// Full-screen layout: editor fills the space and the toolbar sits at the
  /// bottom, so it rides above the keyboard.
  final bool toolbarAtBottom;

  @override
  State<InlineRichEditor> createState() => _InlineRichEditorState();
}

class _InlineRichEditorState extends State<InlineRichEditor> {
  late final QuillController _controller;
  late final FocusNode _focusNode;
  late final ScrollController _scrollController;

  bool get _wantsHtml => widget.outputFormat == 'html';

  @override
  void initState() {
    super.initState();
    _controller = QuillController(
      document:
          FormatConverter.documentFromContent(widget.initialContent) ??
          Document(),
      selection: const TextSelection.collapsed(offset: 0),
    );
    _focusNode = FocusNode();
    _scrollController = ScrollController();
    _controller.addListener(_emitValue);
  }

  @override
  void dispose() {
    _controller.removeListener(_emitValue);
    _controller.dispose();
    _focusNode.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  String? _lastEmitted;

  void _emitValue() {
    if (!mounted) return;
    final delta = _controller.document.toDelta();
    final dynamic value;
    if (_isBlank(delta)) {
      value = null;
    } else if (_wantsHtml) {
      value = FormatConverter.deltaToHtml(delta);
    } else {
      value = FormatConverter.deltaToTipTapDoc(delta);
    }
    final key = value == null
        ? ''
        : (_wantsHtml ? value as String : (value as Map)['content'].toString());
    if (key != _lastEmitted) {
      _lastEmitted = key;
      widget.onChanged(value);
    }
  }

  bool _isBlank(Delta delta) {
    for (final op in delta.operations) {
      if (op.data is String && (op.data as String).trim().isNotEmpty) {
        return false;
      }
    }
    return true;
  }

  Widget _toolbar(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.card,
        border: widget.toolbarAtBottom
            ? Border(top: BorderSide(color: AppColors.border))
            : Border(bottom: BorderSide(color: AppColors.border)),
      ),
      child: Theme(
        data: Theme.of(context).copyWith(
          iconTheme: IconThemeData(color: AppColors.textMuted, size: 17),
        ),
        child: QuillSimpleToolbar(
          controller: _controller,
          config: QuillSimpleToolbarConfig(
            color: AppColors.card,
            multiRowsDisplay: false,
            showDividers: true,
            dialogTheme: editorDialogTheme(context),
            showFontFamily: false,
            showFontSize: false,
            showBoldButton: true,
            showItalicButton: true,
            showSmallButton: false,
            showUnderLineButton: true,
            showStrikeThrough: true,
            showInlineCode: false,
            showColorButton: false,
            showBackgroundColorButton: false,
            showClearFormat: false,
            showAlignmentButtons: false,
            showHeaderStyle: false,
            showListNumbers: true,
            showListBullets: true,
            showListCheck: false,
            showCodeBlock: false,
            showQuote: false,
            showIndent: false,
            showLink: true,
            showUndo: widget.toolbarAtBottom,
            showRedo: false,
            showDirection: false,
            showSearchButton: false,
            showSubscript: false,
            showSuperscript: false,
            buttonOptions: QuillSimpleToolbarButtonOptions(
              base: QuillToolbarBaseButtonOptions(iconSize: 16),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (widget.toolbarAtBottom) {
      return Column(
        children: [
          Expanded(
            child: QuillEditor.basic(
              controller: _controller,
              focusNode: _focusNode,
              scrollController: _scrollController,
              config: QuillEditorConfig(
                placeholder: widget.placeholder,
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
              ),
            ),
          ),
          SafeArea(top: false, child: _toolbar(context)),
        ],
      );
    }
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.inputAll,
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _toolbar(context),
          if (widget.autoGrow)
            ConstrainedBox(
              constraints: BoxConstraints(minHeight: widget.minHeight),
              child: QuillEditor.basic(
                controller: _controller,
                focusNode: _focusNode,
                scrollController: _scrollController,
                config: QuillEditorConfig(
                  scrollable: false,
                  placeholder: widget.placeholder,
                  padding: const EdgeInsets.all(14),
                ),
              ),
            )
          else
            ConstrainedBox(
              constraints: BoxConstraints(minHeight: widget.minHeight),
              child: QuillEditor.basic(
                controller: _controller,
                focusNode: _focusNode,
                scrollController: _scrollController,
                config: QuillEditorConfig(
                  placeholder: widget.placeholder,
                  padding: const EdgeInsets.all(14),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Shared dark dialog theme for editor popups (e.g. link entry).
QuillDialogTheme editorDialogTheme(BuildContext context) => QuillDialogTheme(
  dialogBackgroundColor: AppColors.cardRaised,
  labelTextStyle: TextStyle(
    color: AppColors.textMuted,
    fontSize: 13,
    fontFamily: 'Bricolage',
  ),
  inputTextStyle: TextStyle(
    color: AppColors.text,
    fontSize: 14,
    fontFamily: 'Bricolage',
  ),
  buttonTextStyle: TextStyle(
    color: AppColors.accent,
    fontSize: 13,
    fontWeight: FontWeight.w500,
    fontFamily: 'Bricolage',
  ),
);
