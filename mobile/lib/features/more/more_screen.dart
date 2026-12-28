import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../shared/widgets/list_kit.dart';
import '../clients/clients_screen.dart';
import '../projects/projects_screen.dart';
import '../reviews/reviews_screen.dart';
import '../bookings/bookings_screen.dart';
import '../bank_accounts/bank_accounts_screen.dart';
import '../email/email_screen.dart';
import '../users/users_screen.dart';
import '../settings/settings_screen.dart';
import '../linear/linear_issues_screen.dart';
import '../lead_search/lead_search_screen.dart';
import 'report_issue_screen.dart';
import 'signature_screen.dart';

class MoreScreen extends StatefulWidget {
  const MoreScreen({super.key});

  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  bool _canManageUsers = false;
  bool _canSearchLeads = false;
  bool? _signatureSaved;

  @override
  void initState() {
    super.initState();
    _loadRole();
    _loadSignature();
  }

  Future<void> _loadSignature() async {
    try {
      final saved = await ApiClient.instance.signatureSaved();
      if (mounted) setState(() => _signatureSaved = saved);
    } catch (_) {
      // Leave the status blank when the check fails; the screen itself still opens.
    }
  }

  Future<void> _loadRole() async {
    final roleRow = await AuthService.myRole;
    if (mounted) {
      setState(() {
        _canManageUsers = roleRow?['can_manage_users'] ?? false;
        _canSearchLeads = const {
          'admin',
          'superadmin',
        }.contains(roleRow?['role']);
      });
    }
  }

  Future<void> _open(Widget screen) async {
    Haptic.tap();
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
    if (mounted) _loadSignature();
  }

  @override
  Widget build(BuildContext context) {
    final work = [
      _Item('Clients', LucideIcons.users, () => const ClientsScreen()),
      _Item(
        'Projects',
        LucideIcons.folder_kanban,
        () => const ProjectsScreen(),
      ),
      _Item('Bookings', LucideIcons.calendar, () => const BookingsScreen()),
      _Item('Reviews', LucideIcons.star, () => const ReviewsScreen()),
      _Item('Email', LucideIcons.mail, () => const EmailScreen()),
      if (_canSearchLeads)
        _Item(
          'Find leads',
          LucideIcons.scan_search,
          () => const LeadSearchScreen(),
        )
      else
        _Item(
          'Bank accounts',
          LucideIcons.landmark,
          () => const BankAccountsScreen(),
        ),
    ];
    final rest = [
      _Group('Money', [
        if (_canSearchLeads)
          _Item(
            'Bank accounts',
            LucideIcons.landmark,
            () => const BankAccountsScreen(),
          ),
      ]),
      _Group('Build', [
        _Item('Issues', LucideIcons.code, () => const LinearIssuesScreen()),
        _Item(
          'Report an issue',
          LucideIcons.bug,
          () => const ReportIssueScreen(),
        ),
      ]),
      _Group('System', [
        _Item(
          'My signature',
          LucideIcons.pen_line,
          () => const SignatureScreen(),
          subtitle: switch (_signatureSaved) {
            true => 'Uploaded',
            false => 'Not uploaded yet',
            null => null,
          },
        ),
        if (_canManageUsers)
          _Item('Team', LucideIcons.users_round, () => const UsersScreen()),
        _Item('Settings', LucideIcons.settings, () => const SettingsScreen()),
      ]),
    ];

    final user = AuthService.user;
    final email = user?.email ?? '';
    final meta = user?.userMetadata ?? const {};
    final name = '${meta['full_name'] ?? meta['name'] ?? ''}'.trim();

    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 64,
        titleSpacing: 16,
        title: const ScreenTitle('More'),
        automaticallyImplyLeading: false,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        children: [
          // Profile card opens Settings.
          ListGroup(
            children: [
              ListRow(
                semanticLabel: 'Account. Open settings',
                leading: Avatar(name.isEmpty ? email : name, size: 48),
                title: name.isEmpty ? 'Your account' : name,
                subtitle: email.isEmpty ? 'Settings' : email,
                chevron: true,
                onTap: () => _open(const SettingsScreen()),
              ),
            ],
          ),
          const SectionHead('Work'),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.75,
            children: [
              for (final item in work) _Tile(item: item, onTap: _open),
            ],
          ),
          for (final group in rest)
            if (group.items.isNotEmpty) ...[
              SectionHead(group.label),
              ListGroup(
                children: [
                  for (final item in group.items)
                    ListRow(
                      leading: IconTile(item.icon),
                      title: item.label,
                      subtitle: item.subtitle,
                      chevron: true,
                      onTap: () => _open(item.screen()),
                    ),
                ],
              ),
            ],
        ],
      ),
    );
  }
}

class _Group {
  const _Group(this.label, this.items);
  final String label;
  final List<_Item> items;
}

class _Item {
  const _Item(this.label, this.icon, this.screen, {this.subtitle});
  final String label;
  final String? subtitle;
  final IconData icon;
  final Widget Function() screen;
}

/// Grid tile: icon on top, label at the bottom.
class _Tile extends StatelessWidget {
  const _Tile({required this.item, required this.onTap});

  final _Item item;
  final void Function(Widget screen) onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: item.label,
      child: Material(
        color: AppColors.card,
        borderRadius: AppRadius.lgAll,
        child: InkWell(
          borderRadius: AppRadius.lgAll,
          onTap: () => onTap(item.screen()),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              borderRadius: AppRadius.lgAll,
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                IconTile(item.icon),
                Text(
                  item.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
