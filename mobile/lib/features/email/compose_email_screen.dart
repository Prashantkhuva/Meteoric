import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/rich_text_editor.dart';
import 'sent_emails_screen.dart' show FileCard;

class ComposeEmailScreen extends StatefulWidget {
  const ComposeEmailScreen({super.key, this.initialTo});

  /// Start with this address already in the To list, e.g. from the client page.
  final String? initialTo;

  @override
  State<ComposeEmailScreen> createState() => _ComposeEmailScreenState();
}

class _ComposeEmailScreenState extends State<ComposeEmailScreen> {
  static const _senders = [
    ('contact', 'Contact', 'contact@withmeteoric.com'),
    ('admin', 'Admin', 'admin@withmeteoric.com'),
    ('billing', 'Billing', 'billing@withmeteoric.com'),
    ('support', 'Support', 'support@withmeteoric.com'),
  ];

  static const _maxFiles = 5;
  static const _maxFileSize = 10 * 1024 * 1024;

  String _from = 'contact';
  final _subject = TextEditingController();
  final _search = TextEditingController();
  final _toFocus = FocusNode();
  String _body = '';

  final List<String> _to = [];
  final List<PlatformFile> _files = [];
  bool _uploadingAttachments = false;
  String _searchFilter = 'all';
  bool _sending = false;

  bool _recipientsLoaded = false;
  List<Map<String, dynamic>> _recipients = [];
  String? _recipientsError;

  @override
  void initState() {
    super.initState();
    final to = widget.initialTo?.trim();
    if (to != null && to.isNotEmpty) _to.add(to);
    _loadRecipients();
    _toFocus.addListener(() => setState(() {}));
  }

  bool get _dirty =>
      _to.length > (widget.initialTo?.trim().isNotEmpty == true ? 1 : 0) ||
      _subject.text.trim().isNotEmpty ||
      _body.isNotEmpty ||
      _files.isNotEmpty;

  @override
  void dispose() {
    _subject.dispose();
    _search.dispose();
    _toFocus.dispose();
    super.dispose();
  }

  Future<void> _loadRecipients() async {
    setState(() {
      _recipientsError = null;
    });
    try {
      final res = await ApiClient.instance.emailRecipients();
      if (mounted) {
        setState(() {
          _recipients = ((res['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _recipientsLoaded = true;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _recipientsError = err.toString();
          _recipientsLoaded = true;
        });
      }
    }
  }

  List<Map<String, dynamic>> get _filteredRecipients {
    final q = _search.text.trim().toLowerCase();
    return _recipients.where((r) {
      if (_to.contains(r['email'])) return false;
      final email = (r['email'] ?? '').toLowerCase();
      final name = (r['name'] ?? '').toLowerCase();
      final matchesSearch = q.isEmpty || name.contains(q) || email.contains(q);
      final matchesType = _searchFilter == 'all' || r['type'] == _searchFilter;
      return matchesSearch && matchesType;
    }).toList();
  }

  void _addRecipient(String email) {
    setState(() {
      if (!_to.contains(email)) _to.add(email);
      _search.clear();
    });
  }

  void _addCustomEmail() {
    final trimmed = _search.text.trim();
    if (trimmed.isNotEmpty && trimmed.contains('@')) {
      _addRecipient(trimmed);
    }
  }

  Future<void> _pickFiles() async {
    if (_files.length >= _maxFiles) {
      _snack('Max $_maxFiles files allowed', isError: true);
      return;
    }
    try {
      final picked = await FilePicker.platform.pickFiles(allowMultiple: true);
      if (picked == null || picked.files.isEmpty) return;
      var added = 0;
      for (final f in picked.files) {
        if (_files.length >= _maxFiles) break;
        if (f.size > _maxFileSize) {
          _snack('${f.name} exceeds the 10MB limit', isError: true);
          continue;
        }
        if (!_files.any((x) => x.name == f.name && x.size == f.size)) {
          _files.add(f);
          added++;
        }
      }
      if (added > 0 && mounted) setState(() {});
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    }
  }

  /// Uploads attachments to Supabase Storage and returns [{name,size,path}]
  /// entries, mirroring the web compose flow.
  Future<List<Map<String, dynamic>>> _uploadAttachments() async {
    final uploaded = <Map<String, dynamic>>[];
    if (_files.isEmpty) return uploaded;
    setState(() => _uploadingAttachments = true);
    try {
      final storage = AuthService.instance.storage.from('email-attachments');
      for (final f in _files) {
        if (f.path == null) continue;
        final path =
            'attachments/${DateTime.now().millisecondsSinceEpoch}-${f.name}';
        final bytes = await File(f.path!).readAsBytes();
        await storage.uploadBinary(
          path,
          bytes,
          fileOptions: const FileOptions(
            contentType: 'application/octet-stream',
          ),
        );
        uploaded.add({'name': f.name, 'size': f.size, 'path': path});
      }
    } finally {
      if (mounted) setState(() => _uploadingAttachments = false);
    }
    return uploaded;
  }

  Future<void> _send() async {
    if (_to.isEmpty || _subject.text.trim().isEmpty || _body.isEmpty) {
      _snack('Add recipients, subject and body', isError: true);
      return;
    }
    setState(() => _sending = true);
    try {
      final uploaded = await _uploadAttachments();
      await ApiClient.instance.emailSend({
        'from': _from,
        'to': _to,
        'subject': _subject.text.trim(),
        'body': _body,
        'files': uploaded,
      });
      if (!mounted) return;
      _snack('Email sent');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  Future<void> _pickSender() async {
    final id = await showPickerSheet(
      context,
      hint: 'Send from',
      selectedId: _from,
      options: [
        for (final (value, label, email) in _senders)
          PickerOption(
            id: value,
            title: label,
            subtitle: email,
            leading: const IconTile(LucideIcons.at_sign),
          ),
      ],
    );
    if (id != null && id.isNotEmpty && mounted) setState(() => _from = id);
  }

  Future<bool> _confirmLeave() async {
    if (!_dirty || _sending) return !_sending;
    return confirmDiscard(context);
  }

  bool get _busy => _sending || _uploadingAttachments;

  @override
  Widget build(BuildContext context) {
    final sender = _senders.firstWhere((s) => s.$1 == _from);
    // Once a recipient is chosen the panel only shows while typing a query;
    // otherwise it stays open over Subject/body and swallows taps meant for them.
    final showSuggest =
        _search.text.trim().isNotEmpty || (_toFocus.hasFocus && _to.isEmpty);
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (await _confirmLeave() && context.mounted) Navigator.pop(context);
      },
      child: UnfocusOnTap(
        child: Scaffold(
          appBar: AppBar(
            titleSpacing: 0,
            title: const Text('New email'),
            actions: [
              BarIcon(
                icon: LucideIcons.paperclip,
                tooltip: _files.length >= _maxFiles
                    ? 'Max $_maxFiles files'
                    : 'Attach files',
                onPressed: _busy || _files.length >= _maxFiles
                    ? null
                    : _pickFiles,
              ),
              Padding(
                padding: const EdgeInsets.only(left: 4, right: 12),
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.accent,
                    foregroundColor: AppColors.onAccent,
                    minimumSize: const Size(0, 38),
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    shape: const StadiumBorder(),
                  ),
                  onPressed: _busy ? null : _send,
                  icon: _busy
                      ? SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: AppColors.onAccent,
                          ),
                        )
                      : const Icon(LucideIcons.send, size: 15),
                  label: Text(
                    _uploadingAttachments
                        ? 'Uploading'
                        : (_sending ? 'Sending' : 'Send'),
                  ),
                ),
              ),
            ],
          ),
          body: ListView(
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              _line(
                label: 'From',
                onTap: _pickSender,
                child: Row(
                  children: [
                    Expanded(
                      child: Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: '${sender.$2}  ',
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            TextSpan(
                              text: sender.$3,
                              style: TextStyle(color: AppColors.textMuted),
                            ),
                          ],
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: _lineText,
                      ),
                    ),
                    Icon(
                      LucideIcons.chevron_down,
                      size: 16,
                      color: AppColors.textFaint,
                    ),
                  ],
                ),
              ),
              _line(
                label: 'To',
                onTap: _toFocus.requestFocus,
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    for (final email in _to)
                      _RecipientChip(
                        email: email,
                        onRemove: () => setState(() => _to.remove(email)),
                      ),
                    ConstrainedBox(
                      constraints: const BoxConstraints(minWidth: 140),
                      child: IntrinsicWidth(
                        child: TextField(
                          controller: _search,
                          focusNode: _toFocus,
                          keyboardType: TextInputType.emailAddress,
                          textInputAction: TextInputAction.done,
                          onChanged: (_) => setState(() {}),
                          onSubmitted: (_) {
                            _addCustomEmail();
                            _toFocus.requestFocus();
                          },
                          style: _lineText,
                          decoration: InputDecoration(
                            isDense: true,
                            filled: false,
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            contentPadding: const EdgeInsets.symmetric(
                              vertical: 6,
                            ),
                            hintText: _to.isEmpty
                                ? 'Name or email'
                                : 'Add another',
                            hintStyle: _lineText.copyWith(
                              color: AppColors.textFaint,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              if (showSuggest) _suggestions(),
              _line(
                label: 'Subject',
                child: TextField(
                  controller: _subject,
                  onChanged: (_) => setState(() {}),
                  textCapitalization: TextCapitalization.sentences,
                  style: _lineText.copyWith(fontWeight: FontWeight.w700),
                  decoration: InputDecoration(
                    isDense: true,
                    filled: false,
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    contentPadding: const EdgeInsets.symmetric(vertical: 6),
                    hintText: 'What is this about?',
                    hintStyle: _lineText.copyWith(color: AppColors.textFaint),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: InlineRichEditor(
                  initialContent: _body,
                  // The editor sends null when it is empty.
                  onChanged: (value) => _body = (value as String?) ?? '',
                  outputFormat: 'html',
                  placeholder: 'Write your email...',
                  minHeight: 260,
                  autoGrow: true,
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                child: Row(
                  children: [
                    Expanded(
                      child: SectionHead(
                        _files.isEmpty
                            ? 'Attachments'
                            : 'Attachments · ${_files.length}/$_maxFiles',
                      ),
                    ),
                    TextButton.icon(
                      onPressed: _busy || _files.length >= _maxFiles
                          ? null
                          : _pickFiles,
                      icon: const Icon(LucideIcons.plus, size: 16),
                      label: Text(
                        _files.length >= _maxFiles
                            ? 'Limit reached'
                            : 'Add file',
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
                child: _files.isEmpty
                    ? Text(
                        'Up to $_maxFiles files, 10 MB each.',
                        style: TextStyle(
                          color: AppColors.textFaint,
                          fontSize: 12.5,
                          fontFamily: 'Satoshi',
                        ),
                      )
                    : Column(
                        children: [
                          for (final f in _files)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: FileCard(
                                name: f.name,
                                size: f.size,
                                onRemove: _busy
                                    ? null
                                    : () => setState(() => _files.remove(f)),
                              ),
                            ),
                        ],
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  TextStyle get _lineText =>
      TextStyle(color: AppColors.text, fontSize: 14.5, fontFamily: 'Satoshi');

  /// One mail-header line: fixed-width label, content, hairline below.
  Widget _line({
    required String label,
    required Widget child,
    VoidCallback? onTap,
  }) {
    return InkWell(
      onTap: onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: 52),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          border: Border(bottom: BorderSide(color: AppColors.border)),
        ),
        child: Row(
          children: [
            SizedBox(
              width: 64,
              child: Text(
                label,
                style: TextStyle(
                  color: AppColors.textFaint,
                  fontSize: 13.5,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
            Expanded(child: child),
          ],
        ),
      ),
    );
  }

  /// Recipient type filter + matching contacts, under the To line.
  Widget _suggestions() {
    if (_recipientsError != null) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
        child: Row(
          children: [
            Icon(LucideIcons.circle_alert, size: 16, color: AppColors.red),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Could not load contacts. You can still type an email.',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 12.5,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
            TextButton(onPressed: _loadRecipients, child: const Text('Retry')),
          ],
        ),
      );
    }
    if (!_recipientsLoaded) {
      return const Padding(
        padding: EdgeInsets.all(14),
        child: Center(
          child: SizedBox(
            width: 18,
            height: 18,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
        ),
      );
    }
    final matches = _filteredRecipients.take(8).toList();
    final typed = _search.text.trim();
    return Container(
      color: AppColors.cardRaised,
      padding: const EdgeInsets.only(top: 10, bottom: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ChipRow(
            children: [
              for (final (value, label) in const [
                ('all', 'All'),
                ('client', 'Clients'),
                ('lead', 'Leads'),
                ('prospect', 'Prospects'),
              ])
                AppChip(
                  label: label,
                  selected: _searchFilter == value,
                  onTap: () => setState(() => _searchFilter = value),
                ),
            ],
          ),
          const SizedBox(height: 6),
          if (typed.contains('@') && !_to.contains(typed))
            ListRow(
              leading: const IconTile(LucideIcons.plus),
              title: 'Add "$typed"',
              onTap: _addCustomEmail,
            ),
          for (final r in matches)
            ListRow(
              leading: Avatar('${r['name'] ?? r['email'] ?? '?'}', size: 34),
              title: '${r['name'] ?? r['email'] ?? ''}',
              subtitle: [
                '${r['email'] ?? ''}',
                if (r['type'] != null) _typeLabel('${r['type']}'),
              ].where((e) => e.isNotEmpty).join(' · '),
              onTap: () => _addRecipient('${r['email'] ?? ''}'),
            ),
          if (matches.isEmpty && !typed.contains('@'))
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
              child: Text(
                typed.isEmpty
                    ? 'No contacts in this group.'
                    : 'No contacts match. Type a full email to add it.',
                style: TextStyle(
                  color: AppColors.textFaint,
                  fontSize: 12.5,
                  fontFamily: 'Satoshi',
                ),
              ),
            ),
        ],
      ),
    );
  }

  static String _typeLabel(String t) => switch (t) {
    'client' => 'Client',
    'lead' => 'Lead',
    'prospect' => 'Prospect',
    _ => t,
  };
}

class _RecipientChip extends StatelessWidget {
  const _RecipientChip({required this.email, required this.onRemove});

  final String email;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(4, 3, 2, 3),
      decoration: BoxDecoration(
        color: AppColors.accentSoft,
        borderRadius: AppRadius.pillAll,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Avatar(email, size: 22),
          const SizedBox(width: 6),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 200),
            child: Text(
              email,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: AppColors.text,
                fontSize: 13,
                fontWeight: FontWeight.w600,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
          Semantics(
            button: true,
            label: 'Remove $email',
            child: InkResponse(
              onTap: onRemove,
              radius: 16,
              child: Padding(
                padding: const EdgeInsets.all(5),
                child: Icon(
                  LucideIcons.x,
                  size: 14,
                  color: AppColors.textMuted,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
