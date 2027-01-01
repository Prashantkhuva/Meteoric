import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:flutter_widget_from_html_core/flutter_widget_from_html_core.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/list_page.dart';
import 'compose_email_screen.dart';

/// Email: everything sent, with a way to write a new one.
class SentEmailsScreen extends StatefulWidget {
  const SentEmailsScreen({super.key});

  @override
  State<SentEmailsScreen> createState() => _SentEmailsScreenState();
}

class _SentEmailsScreenState extends State<SentEmailsScreen> {
  late final _list = PagedList(
    cacheKey: 'email_sent_',
    fetch: (p) =>
        ApiClient.instance.emailSent(p['page'] as int, p['pageSize'] as int),
    filters: const {},
  );

  @override
  void dispose() {
    _list.dispose();
    super.dispose();
  }

  Future<bool> _delete(int id) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete this email?',
      message: 'The sent record is removed. The recipient keeps their copy.',
      confirmLabel: 'Delete',
      destructive: true,
    );
    if (!ok) return false;
    try {
      await ApiClient.instance.emailDelete(id);
      if (mounted) Toast.success(context, 'Email record deleted');
      return true;
    } catch (err) {
      if (mounted) Toast.error(context, '$err');
      return false;
    }
  }

  void _compose() =>
      Navigator.of(context)
          .push(AppMotion.page<Object?>(const ComposeEmailScreen()));

  Future<void> _openUrl(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null) return;
    final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!ok && mounted) Toast.error(context, 'Could not open link');
  }

  @override
  Widget build(BuildContext context) => ListPage(
    list: _list,
    title: 'Email',
    noun: 'email records',
    filters: const [],
    actions: [
      CircleButton(
        icon: LucideIcons.pen_line,
        tooltip: 'Write an email',
        onPressed: _compose,
      ),
    ],
    row: (email, state) => _EmailRow(email: email, state: state),
    onOpen: (email) => showAppSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _EmailSheet(
        email: email,
        onDelete: () => _delete(PagedList.idOf(email)),
        onOpenUrl: _openUrl,
      ),
    ),
    onAdd: _compose,
    addLabel: 'Write an email',
    emptyTitle: 'No emails sent yet',
    emptyMessage: 'Emails you send to clients and leads show up here.',
    emptyIcon: LucideIcons.send,
    onDelete: ApiClient.instance.emailDelete,
  );
}

List<String> _recipients(Map<String, dynamic> email) {
  final to = email['to_addresses'] ?? email['to'] ?? email['recipient'];
  if (to is List) return to.map((e) => e.toString()).toList();
  if (to is String && to.isNotEmpty) return [to];
  return const [];
}

List<Map<String, dynamic>> _attachments(Map<String, dynamic> email) {
  final raw = email['attachments'];
  if (raw is! List) return const [];
  return raw.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
}

StatusMeta _statusMeta(String? status) {
  final s = (status ?? '').toLowerCase();
  final label = s.isEmpty
      ? 'Unknown'
      : '${s[0].toUpperCase()}${s.substring(1)}';
  final color = switch (s) {
    'sent' || 'delivered' => AppColors.emerald,
    'failed' || 'bounced' => AppColors.red,
    _ => AppColors.textMuted,
  };
  return StatusMeta(label, color);
}

String _toSummary(List<String> to) {
  if (to.isEmpty) return 'No recipients';
  return to.length == 1 ? to.first : '${to.first} +${to.length - 1}';
}

class _EmailRow extends StatelessWidget {
  const _EmailRow({required this.email, required this.state});

  final Json email;
  final RowState state;

  @override
  Widget build(BuildContext context) {
    final subject = '${email['subject'] ?? ''}'.trim();
    final to = _recipients(email);
    final status = _statusMeta(email['status'] as String?);
    final files = _attachments(email).length;
    return RecordRow(
      semanticLabel: 'Email: $subject, to ${_toSummary(to)}, ${status.label}',
      state: state,
      leading: Avatar(to.isEmpty ? '?' : to.first),
      title: subject.isEmpty ? 'No subject' : subject,
      subtitle: 'To ${_toSummary(to)}',
      note: [
        Fmt.timeAgo(email['created_at'] as String?),
        if (files > 0) '$files ${files == 1 ? 'file' : 'files'}',
      ].join(', '),
      tail: StatusBadge(meta: status),
    );
  }
}

class _EmailSheet extends StatelessWidget {
  const _EmailSheet({
    required this.email,
    required this.onDelete,
    required this.onOpenUrl,
  });

  final Map<String, dynamic> email;
  final Future<bool> Function() onDelete;
  final void Function(String url) onOpenUrl;

  @override
  Widget build(BuildContext context) {
    final subject = '${email['subject'] ?? ''}'.trim();
    final body = (email['body'] as String?) ?? '';
    final to = _recipients(email);
    final files = _attachments(email);
    final status = _statusMeta(email['status'] as String?);
    final from = (email['from_address'] as String?) ?? '—';

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      maxChildSize: 0.95,
      minChildSize: 0.4,
      builder: (context, scroll) => ListView(
        controller: scroll,
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        children: [
          const SheetGrabber(),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  subject.isEmpty ? '(No subject)' : subject,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 20,
                    height: 1.25,
                    fontWeight: FontWeight.w500,
                    fontFamily: 'Bricolage',
                  ),
                ),
              ),
              const SizedBox(width: 12),
              StatusBadge(meta: status),
            ],
          ),
          const SizedBox(height: 14),
          KvCard(
            rows: [
              ('From', from),
              ('To', to.isEmpty ? '—' : to.join(', ')),
              ('Sent', Fmt.dateTime(email['created_at'] as String?)),
            ],
          ),
          const SizedBox(height: 18),
          if (body.isEmpty)
            Text(
              'No message body.',
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 13.5,
                fontStyle: FontStyle.italic,
                fontFamily: 'Bricolage',
              ),
            )
          else
            DefaultTextStyle.merge(
              style: TextStyle(
                color: AppColors.text,
                fontSize: 14,
                height: 1.55,
                fontFamily: 'Bricolage',
              ),
              child: HtmlWidget(
                body,
                onTapUrl: (url) {
                  onOpenUrl(url);
                  return true;
                },
              ),
            ),
          if (files.isNotEmpty) ...[
            const SizedBox(height: 20),
            SectionHead('Attachments · ${files.length}'),
            for (final f in files)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: FileCard(
                  name: (f['name'] as String?) ?? 'Attachment',
                  onTap: () {
                    final url = f['url'];
                    if (url is String && url.isNotEmpty) onOpenUrl(url);
                  },
                ),
              ),
          ],
          const SizedBox(height: 20),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.red,
              side: BorderSide(color: AppColors.red.withValues(alpha: 0.4)),
              minimumSize: const Size.fromHeight(48),
            ),
            onPressed: () async {
              final deleted = await onDelete();
              if (deleted && context.mounted) Navigator.of(context).pop();
            },
            icon: const Icon(LucideIcons.trash, size: 16),
            label: const Text('Delete record'),
          ),
        ],
      ),
    );
  }
}

/// Attachment card: file icon, name, type/size, open or remove action.
/// Shared with compose.
class FileCard extends StatelessWidget {
  const FileCard({
    super.key,
    required this.name,
    this.size,
    this.onTap,
    this.onRemove,
  });

  final String name;
  final int? size;
  final VoidCallback? onTap;
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) {
    final ext = name.contains('.') ? name.split('.').last.toUpperCase() : '';
    return Material(
      color: AppColors.card,
      shape: RoundedRectangleBorder(
        borderRadius: AppRadius.mdAll,
        side: BorderSide(color: AppColors.border),
      ),
      child: InkWell(
        borderRadius: AppRadius.mdAll,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 6, 10),
          child: Row(
            children: [
              const IconTile(LucideIcons.file_text),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AppColors.text,
                        fontSize: 13.5,
                        fontWeight: FontWeight.w500,
                        fontFamily: 'Bricolage',
                      ),
                    ),
                    if (ext.isNotEmpty || size != null)
                      Text(
                        [
                          if (ext.isNotEmpty) ext,
                          if (size != null) _fmtSize(size!),
                        ].join(' · '),
                        style: TextStyle(
                          color: AppColors.textFaint,
                          fontSize: 11.5,
                          fontFamily: 'Bricolage',
                        ),
                      ),
                  ],
                ),
              ),
              if (onRemove != null)
                IconButton(
                  tooltip: 'Remove $name',
                  onPressed: onRemove,
                  icon: Icon(
                    LucideIcons.x,
                    size: 18,
                    color: AppColors.textMuted,
                  ),
                )
              else if (onTap != null)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: Icon(
                    LucideIcons.external_link,
                    size: 16,
                    color: AppColors.textFaint,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  static String _fmtSize(int bytes) {
    if (bytes >= 1024 * 1024) {
      return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
    }
    return '${(bytes / 1024).ceil()} KB';
  }
}
