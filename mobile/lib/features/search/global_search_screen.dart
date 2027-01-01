import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/theme.dart';
import '../bookings/booking_detail_screen.dart';
import '../clients/client_detail_screen.dart';
import '../email/sent_emails_screen.dart';
import '../invoices/invoice_detail_screen.dart';
import '../leads/lead_detail_screen.dart';
import '../projects/project_detail_screen.dart';
import '../proposals/proposal_detail_screen.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/error_views.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';

/// Global search across leads, clients, invoices, proposals, projects,
/// bookings and sent emails. Debounced server search (300ms, min 2 chars) via
/// `/api/admin/search`; tapping a row opens the entity's detail screen.
class GlobalSearchScreen extends StatefulWidget {
  const GlobalSearchScreen({super.key});

  @override
  State<GlobalSearchScreen> createState() => _GlobalSearchScreenState();
}

class _GlobalSearchScreenState extends State<GlobalSearchScreen> {
  static const _recentsKey = 'global_search_recents';
  static const _recentsMax = 5;

  final _search = TextEditingController();
  Timer? _debounce;
  int _seq = 0;
  List<Map<String, dynamic>> _groups = [];
  List<String> _recents = [];
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadRecents();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _loadRecents() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_recentsKey);
      final parsed = raw == null ? null : jsonDecode(raw);
      if (!mounted) return;
      setState(() {
        _recents = parsed is List
            ? parsed.whereType<String>().take(_recentsMax).toList()
            : <String>[];
      });
    } catch (_) {
      // recents unavailable — skip
    }
  }

  Future<void> _saveRecent(String q) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final next = [
        q,
        ..._recents.where((r) => r != q),
      ].take(_recentsMax).toList();
      await prefs.setString(_recentsKey, jsonEncode(next));
      if (mounted) setState(() => _recents = next);
    } catch (_) {
      // recents unavailable — skip
    }
  }

  Future<void> _clearRecents() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_recentsKey);
    } catch (_) {
      // ignore
    }
    if (mounted) setState(() => _recents = []);
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    final q = value.trim();
    if (q.length < 2) {
      _seq++;
      if (mounted) {
        setState(() {
          _groups = [];
          _loading = false;
          _error = null;
        });
      }
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    _debounce = Timer(const Duration(milliseconds: 300), () async {
      final seq = ++_seq;
      try {
        final res = await ApiClient.instance.globalSearch(q);
        if (!mounted || seq != _seq) return;
        final err = res['error'];
        if (err is String && err.isNotEmpty && res['groups'] == null) {
          setState(() {
            _error = err;
            _groups = [];
            _loading = false;
          });
          return;
        }
        final raw = res['groups'];
        final groups = raw is List
            ? raw.whereType<Map<String, dynamic>>().toList()
            : <Map<String, dynamic>>[];
        setState(() {
          _groups = groups;
          _loading = false;
        });
        if (groups.isNotEmpty) unawaited(_saveRecent(q));
      } catch (e) {
        if (!mounted || seq != _seq) return;
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    });
  }

  void _clear() {
    _search.clear();
    _onChanged('');
    setState(() {});
  }

  void _open(String groupKey, Map<String, dynamic> item) {
    final data = item['data'];
    final row = data is Map<String, dynamic> ? data : <String, dynamic>{};
    Haptic.tap();
    final navigator = Navigator.of(context);
    switch (groupKey) {
      case 'leads':
        navigator.push(AppMotion.page(LeadDetailScreen(lead: row)));
      case 'clients':
        navigator.push(AppMotion.page(ClientDetailScreen(client: row)));
      case 'invoices':
        navigator.push(AppMotion.page(InvoiceDetailScreen(invoice: row)));
      case 'proposals':
        navigator.push(AppMotion.page(ProposalDetailScreen(proposal: row)));
      case 'projects':
        navigator.push(AppMotion.page(ProjectDetailScreen(project: row)));
      case 'bookings':
        navigator.push(AppMotion.page(BookingDetailScreen(booking: row)));
      case 'sent_emails':
        navigator.push(AppMotion.page(const SentEmailsScreen()));
    }
  }

  StatusMeta? _statusMeta(String groupKey, String? status) {
    if (status == null || status.isEmpty) return null;
    switch (groupKey) {
      case 'leads':
        return Status.get(Status.leads, status);
      case 'clients':
        return Status.get(Status.clients, status);
      case 'invoices':
        return Status.get(Status.invoices, status);
      case 'proposals':
        return Status.get(Status.proposals, status);
      case 'projects':
        return Status.get(Status.projects, status);
      case 'sent_emails':
        return status == 'sent'
            ? StatusMeta('Sent', AppColors.emerald)
            : StatusMeta(status, AppColors.textMuted);
      case 'bookings':
        return StatusMeta(status, AppColors.textMuted);
      default:
        return null;
    }
  }

  IconData _groupIcon(String groupKey) {
    switch (groupKey) {
      case 'leads':
        return LucideIcons.user_round;
      case 'clients':
        return LucideIcons.building;
      case 'invoices':
        return LucideIcons.receipt;
      case 'proposals':
        return LucideIcons.file_text;
      case 'projects':
        return LucideIcons.folder_kanban;
      case 'bookings':
        return LucideIcons.calendar;
      case 'sent_emails':
        return LucideIcons.mail;
      default:
        return LucideIcons.search;
    }
  }

  String _type = 'all';

  @override
  Widget build(BuildContext context) {
    final q = _search.text.trim();
    return UnfocusOnTap(
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
                child: Row(
                  children: [
                    if (Navigator.of(context).canPop()) const PageBack(),
                    Expanded(
                      child: SearchField(
                        controller: _search,
                        autofocus: true,
                        hint: 'Leads, clients, invoices',
                        onChanged: (v) {
                          if (_type != 'all') setState(() => _type = 'all');
                          _onChanged(v);
                        },
                        onClear: _clear,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(child: _buildResults(q)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildResults(String q) {
    if (q.length < 2) {
      final hint = _hint('Type at least 2 characters to search everything.');
      if (_recents.isEmpty) return hint;
      return ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        children: [
          SectionHead(
            'Recent',
            action: 'Clear',
            onAction: _clearRecents,
            padding: const EdgeInsets.fromLTRB(0, 10, 0, 6),
          ),
          ListGroup(
            children: [
              for (final r in _recents)
                ListRow(
                  leading: const IconTile(LucideIcons.rotate_ccw_clock),
                  title: r,
                  subtitle: 'Search again',
                  onTap: () {
                    _search.text = r;
                    _onChanged(r);
                    setState(() {});
                  },
                ),
            ],
          ),
          const SizedBox(height: 32),
          hint,
        ],
      );
    }
    if (_error != null) {
      return ErrorStateView(
        error: _error,
        onRetry: () => _onChanged(_search.text),
      );
    }
    if (_loading) {
      return const SkeletonList();
    }
    if (_groups.isEmpty) {
      return EmptyState(
        title: 'No results',
        message: 'Nothing matches "$q". Try a name, company or number.',
        icon: LucideIcons.search_x,
      );
    }

    List<Map<String, dynamic>> rowsOf(Map<String, dynamic> g) {
      final items = g['items'];
      return items is List
          ? items.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
    }

    final shown = _type == 'all'
        ? _groups
        : _groups.where((g) => g['key'] == _type).toList();
    return Column(
      children: [
        if (_groups.length > 1)
          Padding(
            padding: const EdgeInsets.only(top: 4, bottom: 4),
            child: ChipRow(
              children: [
                AppChip(
                  label: 'All',
                  selected: _type == 'all',
                  onTap: () => setState(() => _type = 'all'),
                ),
                for (final g in _groups)
                  AppChip(
                    label: (g['label'] as String?) ?? '',
                    icon: _groupIcon('${g['key']}'),
                    count: g['count'] is int
                        ? g['count'] as int
                        : rowsOf(g).length,
                    selected: _type == g['key'],
                    onTap: () => setState(() => _type = '${g['key']}'),
                  ),
              ],
            ),
          ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
            children: [
              for (final g in shown) ...[
                SectionHead(
                  g['count'] is int
                      ? '${g['label'] ?? ''} · ${g['count']}'
                      : '${g['label'] ?? ''}',
                ),
                ListGroup(
                  children: [
                    for (final item in rowsOf(g))
                      ListRow(
                        leading: _leading('${g['key']}', item),
                        title: (item['title'] as String?) ?? '',
                        subtitle: _combinedSubtitle(item),
                        trailing: switch (_statusMeta(
                          '${g['key']}',
                          item['meta'] as String?,
                        )) {
                          final m? => StatusBadge(meta: m),
                          null => null,
                        },
                        onTap: () => _open('${g['key']}', item),
                      ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _leading(String group, Map<String, dynamic> item) {
    final title = (item['title'] as String?) ?? '?';
    return switch (group) {
      'leads' => Avatar(title),
      'clients' => ClientSwatch(
        id: item['data'] is Map ? (item['data'] as Map)['id'] : null,
        name: title,
      ),
      _ => IconTile(_groupIcon(group)),
    };
  }

  String? _combinedSubtitle(Map<String, dynamic> item) {
    final sub = (item['subtitle'] as String?) ?? '';
    final matched = item['matched'];
    final matchedFields = matched is List
        ? matched
              .whereType<String>()
              .map((f) => f.replaceAll(RegExp(r'[._]'), ' '))
              .toList()
        : <String>[];
    final parts = [
      if (sub.isNotEmpty) sub,
      if (matchedFields.isNotEmpty) 'in ${matchedFields.join(', ')}',
    ];
    return parts.isEmpty ? null : parts.join(' · ');
  }

  Widget _hint(String text) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 32),
        child: Text(
          text,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppColors.textFaint,
            fontSize: 13,
            fontFamily: 'Bricolage',
          ),
        ),
      ),
    );
  }
}
