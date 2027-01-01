import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../shared/widgets/brand_logo.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/hub.dart';
import '../../shared/widgets/list_kit.dart';
import '../bank_accounts/bank_accounts_screen.dart';
import '../email/email_screen.dart';
import '../linear/linear_issues_screen.dart';
import '../reviews/reviews_screen.dart';
import '../settings/settings_screen.dart';
import '../users/users_screen.dart';
import 'report_issue_screen.dart';
import 'signature_screen.dart';

/// Account menu, opened from the crest on Home: everything that is not part
/// of the daily round.
class MoreScreen extends StatefulWidget {
  const MoreScreen({super.key});

  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  bool _canManageUsers = false;
  String _role = '';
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
    final row = await AuthService.myRole;
    if (mounted) {
      setState(() {
        _canManageUsers = row?['can_manage_users'] ?? false;
        _role = '${row?['role'] ?? ''}';
      });
    }
  }

  Future<void> _open(Widget screen) async {
    Haptic.tap();
    await Navigator.of(context).push(AppMotion.page<Object?>(screen));
    if (mounted) _loadSignature();
  }

  @override
  Widget build(BuildContext context) {
    final items = <(IconData, String, String, Widget)>[
      (
        LucideIcons.mail,
        'Email',
        'Write and see sent mail',
        const EmailScreen(),
      ),
      (
        LucideIcons.star,
        'Reviews',
        'Approve what goes on the website',
        const ReviewsScreen(),
      ),
      (
        LucideIcons.landmark,
        'Bank accounts',
        'Where clients pay you',
        const BankAccountsScreen(),
      ),
      if (_canManageUsers)
        (
          LucideIcons.users_round,
          'Team',
          'People and what they can do',
          const UsersScreen(),
        ),
      (
        LucideIcons.code,
        'Issues',
        'Work tracked in Linear',
        const LinearIssuesScreen(),
      ),
      (
        LucideIcons.bug,
        'Report an issue',
        'Send a screenshot and a note',
        const ReportIssueScreen(),
      ),
      (
        LucideIcons.pen_line,
        'My signature',
        switch (_signatureSaved) {
          true => 'Uploaded',
          false => 'Not uploaded yet',
          null => 'Used on agreements',
        },
        const SignatureScreen(),
      ),
      (
        LucideIcons.settings,
        'Settings',
        'Security, updates, sign out',
        const SettingsScreen(),
      ),
    ];

    final user = AuthService.user;
    final email = user?.email ?? '';
    final meta = user?.userMetadata ?? const {};
    final name = '${meta['full_name'] ?? meta['name'] ?? ''}'.trim();
    final role = _role.isEmpty
        ? ''
        : _role[0].toUpperCase() + _role.substring(1).replaceAll('_', ' ');

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: ListView(
          padding: EdgeInsets.fromLTRB(
            20,
            8,
            20,
            24 + MediaQuery.paddingOf(context).bottom,
          ),
          children: [
            Row(
              children: [
                const PageBack(),
                const Spacer(),
                CircleButton(
                  icon: LucideIcons.settings,
                  tooltip: 'Settings',
                  onPressed: () => _open(const SettingsScreen()),
                ),
              ],
            ),
            const SizedBox(height: 18),
            Row(
              children: [
                Container(
                  width: 62,
                  height: 62,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: AppColors.accent,
                    shape: BoxShape.circle,
                  ),
                  child: CrestMark(size: 36, color: AppColors.onAccent),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name.isEmpty ? 'Your account' : name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppText.display(
                          TextStyle(color: AppColors.text, fontSize: 25),
                          tabular: false,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        [
                          if (role.isNotEmpty) role,
                          if (email.isNotEmpty) email,
                        ].join(', '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 13.5,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 22),
            ListGroup(
              children: [
                for (final (i, item) in items.indexed)
                  EntranceFade(
                    index: i,
                    child: ListRow(
                      leading: CircleAvatar(
                        radius: 21,
                        backgroundColor: AppColors.card,
                        child: Icon(item.$1, size: 19, color: AppColors.text),
                      ),
                      title: item.$2,
                      subtitle: item.$3,
                      chevron: true,
                      onTap: () => _open(item.$4),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
