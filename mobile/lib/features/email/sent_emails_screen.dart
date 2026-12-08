import 'package:flutter/material.dart';
import 'package:flutter_widget_from_html_core/flutter_widget_from_html_core.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/data_cache.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/bulk_actions_bar.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/error_views.dart';
import 'compose_email_screen.dart';

/// Email hub: sent emails list with a Compose FAB.
class SentEmailsScreen extends StatefulWidget {
  const SentEmailsScreen({super.key});

  @override
  State<SentEmailsScreen> createState() => _SentEmailsScreenState();
}

class _SentEmailsScreenState extends State<SentEmailsScreen> {
  static const _pageSize = 15;

  List<Map<String, dynamic>> _emails = [];
  int _total = 0;
  int _page = 1;
  bool _loading = true;
  Object? _error;

  final Set<int> _selected = {};
  bool _busy = false;
  bool _selectMode = false;

  bool get _selecting => _selectMode || _selected.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      void apply(Map<String, dynamic> res) {
        if (!mounted) return;
        setState(() {
          _emails = ((res['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _total = (res['total'] as num?)?.toInt() ?? 0;
          _selected.clear();
          _loading = false;
        });
      }

      final (cached, _) = await DataCache.instance.getOrFetch(
        key: 'email_sent_${_page}_$_pageSize',
        fetch: () => ApiClient.instance.emailSent(_page, _pageSize),
        ttl: const Duration(minutes: 5),
        onRevalidated: apply,
      );
      apply(cached ?? const {});
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  int _id(Map<String, dynamic> row) => (row['id'] as num).toInt();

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
      if (!mounted) return true;
      DataCache.instance.invalidatePrefix('email_sent_');
      _snack('Email record deleted');
      _load(silent: true);
      return true;
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
      return false;
    }
  }

  Future<void> _bulkDelete() async {
    final ok = await confirmBulkDelete(
      context,
      count: _selected.length,
      label: 'email records',
    );
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    var failed = 0;
    for (final id in _selected.toList()) {
      try {
        await ApiClient.instance.emailDelete(id);
      } catch (_) {
        failed++;
      }
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _selected.clear();
      _selectMode = false;
    });
    DataCache.instance.invalidatePrefix('email_sent_');
    _snack(
      failed == 0 ? 'Deleted successfully' : 'Deleted with $failed failures',
      isError: failed > 0,
    );
    _load(silent: true);
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  void _exitSelect() => setState(() {
    _selected.clear();
    _selectMode = false;
  });

  Future<void> _compose() async {
    final sent = await Navigator.of(context)
        .push<bool>(AppMotion.page(const ComposeEmailScreen()));
    if (!mounted) return;
    if (sent == true) {
      DataCache.instance.invalidatePrefix('email_sent_');
      _page = 1;
      _load(silent: true);
    }
  }

  Future<void> _openDetail(Map<String, dynamic> email) async {
    await showAppSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _EmailSheet(
        email: email,
        onDelete: () => _delete(_id(email)),
        onOpenUrl: _openUrl,
      ),
    );
  }

  Future<void> _openUrl(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null) return;
    final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!ok && mounted) _snack('Could not open link', isError: true);
  }

  @override
  Widget build(BuildContext context) {
    final canPop = Navigator.of(context).canPop();
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 64,
        titleSpacing: _selecting || canPop ? 0 : 16,
        title: _selecting
            ? Text('${_selected.length} selected')
            : ScreenTitle('Email', count: _loading ? null : _total),
        automaticallyImplyLeading: !_selecting,
        leading: _selecting
            ? IconButton(
                tooltip: 'Cancel selection',
                icon: Icon(LucideIcons.x, size: 20, color: AppColors.text),
                onPressed: _exitSelect,
              )
            : null,
        actions: _selecting
            ? [
                TextButton(
                  onPressed: () => setState(() {
                    if (_selected.length == _emails.length) {
                      _selected.clear();
                    } else {
                      _selected
                        ..clear()
                        ..addAll(_emails.map(_id));
                    }
                  }),
                  child: Text(
                    _selected.length == _emails.length && _emails.isNotEmpty
                        ? 'Clear all'
                        : 'Select all',
                  ),
                ),
                const SizedBox(width: 8),
              ]
            : [
                MoreMenu(
                  actions: [
                    MenuAction(
                      'Select',
                      LucideIcons.list_checks,
                      () => setState(() => _selectMode = true),
                    ),
                    MenuAction('Refresh', LucideIcons.refresh_cw, _load),
                  ],
                ),
                const SizedBox(width: 4),
              ],
      ),
      body: _buildBody(),
      bottomNavigationBar: _selected.isNotEmpty
          ? BulkActionBar(
              count: _selected.length,
              busy: _busy,
              onClear: _exitSelect,
              onDelete: _bulkDelete,
            )
          : (_total > _pageSize && !_selecting
                ? PaginationBar(
                    page: _page,
                    total: _total,
                    pageSize: _pageSize,
                    onPageChanged: (p) {
                      setState(() => _page = p);
                      _load();
                    },
                  )
                : null),
      floatingActionButton: _selecting
          ? null
          : AppFab(onPressed: _compose, label: 'Compose'),
    );
  }

  Widget _buildBody() {
    if (_loading) return const SkeletonList();
    if (_error != null) return ErrorStateView(error: _error, onRetry: _load);
    if (_emails.isEmpty) {
      return EmptyState(
        title: 'No emails sent yet',
        message: 'Emails you send to clients and leads show up here.',
        icon: LucideIcons.send,
        action: 'Compose email',
        onAction: _compose,
      );
    }

    return RefreshIndicator(
      onRefresh: _load,
      color: AppColors.accent,
      backgroundColor: AppColors.card,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
            sliver: SliverListGroup(
              itemCount: _emails.length,
              itemBuilder: (context, i) {
                final email = _emails[i];
                final id = _id(email);
                final isSelected = _selected.contains(id);
                return EntranceFade(
                  index: i,
                  child: _EmailRow(
                    email: email,
                    selected: isSelected,
                    selecting: _selecting,
                    onTap: () {
                      if (_selecting) {
                        setState(
                          () => isSelected
                              ? _selected.remove(id)
                              : _selected.add(id),
                        );
                      } else {
                        _openDetail(email);
                      }
                    },
                    onLongPress: () => setState(() => _selected.add(id)),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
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
  const _EmailRow({
    required this.email,
    required this.onTap,
    required this.onLongPress,
    this.selected = false,
    this.selecting = false,
  });

  final Map<String, dynamic> email;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final bool selected;
  final bool selecting;

  @override
  Widget build(BuildContext context) {
    final subject = '${email['subject'] ?? ''}'.trim();
    final to = _recipients(email);
    final hasFiles = _attachments(email).isNotEmpty;
    final status = _statusMeta(email['status'] as String?);

    return ListRow(
      semanticLabel: 'Email: $subject, to ${_toSummary(to)}, ${status.label}',
      selected: selected,
      onTap: onTap,
      onLongPress: onLongPress,
      leading: selecting
          ? CheckMark(checked: selected)
          : Avatar(to.isEmpty ? '?' : to.first),
      title: subject.isEmpty ? '(No subject)' : subject,
      titleMaxLines: 2,
      subtitleWidget: Row(
        children: [
          if (hasFiles) ...[
            Icon(LucideIcons.paperclip, size: 12, color: AppColors.textFaint),
            const SizedBox(width: 4),
          ],
          Expanded(
            child: Text(
              'To ${_toSummary(to)}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: AppColors.textMuted,
                fontSize: 12.5,
                fontFamily: 'Satoshi',
              ),
            ),
          ),
        ],
      ),
      trailing: RowEnd(
        top: StatusBadge(meta: status),
        caption: Fmt.timeAgo(email['created_at'] as String?),
      ),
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
                    fontWeight: FontWeight.w600,
                    fontFamily: 'Clash Display',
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
                fontFamily: 'Satoshi',
              ),
            )
          else
            DefaultTextStyle.merge(
              style: TextStyle(
                color: AppColors.text,
                fontSize: 14,
                height: 1.55,
                fontFamily: 'Satoshi',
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
                        fontWeight: FontWeight.w600,
                        fontFamily: 'Satoshi',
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
                          fontFamily: 'Satoshi',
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
