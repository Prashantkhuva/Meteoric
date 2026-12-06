import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/formatters.dart';
import '../../core/supabase.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/form_kit.dart';
import '../../shared/widgets/list_kit.dart';

// ── Roles ──────────────────────────────────────────────────────────────

const _roleOrder = ['superadmin', 'admin', 'speaker'];

const _roleLabels = {
  'superadmin': 'Superadmin',
  'admin': 'Admin',
  'speaker': 'Speaker',
};

const _roleDescriptions = {
  'superadmin': 'Full access. Manage users, all data, send emails, settings.',
  'admin': 'Create and edit all data. Send proposals and invoices.',
  'speaker': 'View-only. Sees all data but cannot edit or send emails.',
};

const _rolePermissions = {
  'superadmin': [
    'Manage team members',
    'Full data access',
    'Send emails',
    'System settings',
  ],
  'admin': [
    'View & edit all data',
    'Send proposals & invoices',
    'Manage projects',
  ],
  'speaker': ['View all data', 'Read-only access'],
};

StatusMeta _roleMeta(String role) => StatusMeta(
  _roleLabels[role] ?? (role.isEmpty ? 'No role' : role),
  switch (role) {
    'superadmin' => AppColors.accent,
    'admin' => AppColors.emerald,
    _ => AppColors.textMuted,
  },
);

StatusMeta _statusMeta(bool onboarded) => onboarded
    ? StatusMeta('Active', AppColors.emerald)
    : StatusMeta('Invite pending', AppColors.amber);

String _nameOf(Map<String, dynamic> u) {
  final name = (u['full_name'] as String?) ?? '';
  return name.isNotEmpty ? name : (u['email'] as String?) ?? 'Unnamed';
}

/// Role chooser that explains each role. Returns the picked role or null.
Future<String?> _pickRole(
  BuildContext context, {
  required String current,
  String title = 'Change role',
}) {
  return showAppSheet<String>(
    context: context,
    builder: (ctx) => SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SheetGrabber(),
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 0, 4, 12),
              child: Text(
                title,
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 18,
                  fontWeight: FontWeight.w600,
                  fontFamily: 'Clash Display',
                ),
              ),
            ),
            for (final r in _roleOrder)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: _RoleOption(
                  role: r,
                  selected: r == current,
                  onTap: () => Navigator.pop(ctx, r),
                ),
              ),
          ],
        ),
      ),
    ),
  );
}

class _RoleOption extends StatelessWidget {
  const _RoleOption({
    required this.role,
    required this.selected,
    required this.onTap,
  });

  final String role;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final meta = _roleMeta(role);
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? AppColors.accentSoft : AppColors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(
            color: selected ? AppColors.accent : AppColors.border,
            width: selected ? 1.5 : 1,
          ),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 10,
                  height: 10,
                  margin: const EdgeInsets.only(top: 5),
                  decoration: BoxDecoration(
                    color: meta.color,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        meta.label,
                        style: TextStyle(
                          color: AppColors.text,
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        _roleDescriptions[role] ?? '',
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 12.5,
                          height: 1.35,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ],
                  ),
                ),
                if (selected)
                  Icon(
                    LucideIcons.circle_check,
                    size: 20,
                    color: AppColors.accent,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ── Screen ─────────────────────────────────────────────────────────────

class UsersScreen extends StatefulWidget {
  const UsersScreen({super.key});

  @override
  State<UsersScreen> createState() => _UsersScreenState();
}

class _UsersScreenState extends State<UsersScreen> {
  bool _loading = true;
  bool _canManageUsers = false;
  bool _isSuperadmin = false;
  String? _currentUserId;
  List<Map<String, dynamic>> _users = [];
  String? _changingRoleFor;
  String? _resendingFor;

  final _search = TextEditingController();
  String _roleFilter = 'all';

  static const _roleOptions = [
    MapEntry('superadmin', 'Superadmin'),
    MapEntry('admin', 'Admin'),
    MapEntry('speaker', 'Speaker'),
  ];

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    final u = AuthService.user;
    _currentUserId = u?.id;
    final roleRow = await AuthService.myRole;
    if (!mounted) return;
    final role = roleRow?['role'] as String? ?? '';
    _canManageUsers = roleRow?['can_manage_users'] ?? false;
    _isSuperadmin =
        role == 'superadmin' || u?.email == 'work.prashantkhuva@gmail.com';
    await _loadUsers();
  }

  Future<void> _loadUsers() async {
    setState(() => _loading = true);
    try {
      final data = await ApiClient.instance.usersListWithRoles();
      final list = data['users'];
      if (list is List) _users = list.cast<Map<String, dynamic>>();
    } catch (err) {
      if (mounted) Toast.error(context, _clean(err));
    }
    if (mounted) setState(() => _loading = false);
  }

  List<Map<String, dynamic>> get _filteredUsers {
    var result = _users;
    final q = _search.text.toLowerCase().trim();
    if (q.isNotEmpty) {
      result = result.where((u) {
        final name = (u['full_name'] as String? ?? '').toLowerCase();
        final email = (u['email'] as String? ?? '').toLowerCase();
        return name.contains(q) || email.contains(q);
      }).toList();
    }
    if (_roleFilter != 'all') {
      result = result.where((u) => u['role'] == _roleFilter).toList();
    }
    return result;
  }

  Future<void> _changeRole(String userId, String newRole) async {
    setState(() => _changingRoleFor = userId);
    try {
      await ApiClient.instance.usersUpdateRole({
        'userId': userId,
        'role': newRole,
      });
      if (!mounted) return;
      Toast.success(context, 'Role updated');
      await _loadUsers();
    } catch (err) {
      if (mounted) Toast.error(context, _clean(err));
    }
    if (mounted) setState(() => _changingRoleFor = null);
  }

  Future<void> _resendInvite(String userId) async {
    setState(() => _resendingFor = userId);
    try {
      await ApiClient.instance.usersResendInvite({'userId': userId});
      if (!mounted) return;
      Toast.success(context, 'Invitation resent');
    } catch (err) {
      if (mounted) Toast.error(context, _clean(err));
    }
    if (mounted) setState(() => _resendingFor = null);
  }

  Future<bool> _deleteUser(Map<String, dynamic> user) async {
    final email = user['email'] as String? ?? '';
    final userId = user['id'] as String?;
    if (userId == null) return false;

    final confirmed = await showConfirmDialog(
      context,
      title: 'Delete ${_nameOf(user)}?',
      message:
          '$email loses access right away and their account is removed. This cannot be undone.',
      confirmLabel: 'Delete user',
      destructive: true,
    );
    if (!confirmed || !mounted) return false;

    try {
      await ApiClient.instance.usersDelete({'userId': userId});
      if (!mounted) return false;
      Toast.success(context, '$email has been removed');
      await _loadUsers();
      return true;
    } catch (err) {
      if (mounted) Toast.error(context, _clean(err));
    }
    return false;
  }

  void _showInviteSheet() {
    showAppSheet(
      context: context,
      isScrollControlled: true,
      builder: (_) => _InviteSheet(
        onInvited: () {
          Navigator.pop(context);
          _loadUsers();
        },
      ),
    );
  }

  void _openMember(Map<String, dynamic> user) {
    final id = user['id'] as String?;
    showAppSheet(
      context: context,
      isScrollControlled: true,
      builder: (sheetCtx) => _MemberSheet(
        user: user,
        canManage: _canManageUsers,
        canDelete: _isSuperadmin && id != _currentUserId,
        onChangeRole: () async {
          final role = await _pickRole(
            sheetCtx,
            current: (user['role'] as String?) ?? '',
          );
          if (role == null || role == user['role'] || id == null) return;
          if (sheetCtx.mounted) Navigator.pop(sheetCtx);
          await _changeRole(id, role);
        },
        onResend: id == null
            ? null
            : () async {
                Navigator.pop(sheetCtx);
                await _resendInvite(id);
              },
        onDelete: () async {
          final deleted = await _deleteUser(user);
          if (deleted && sheetCtx.mounted) Navigator.pop(sheetCtx);
        },
      ),
    );
  }

  String _clean(Object e) {
    final s = e.toString().replaceFirst('Exception: ', '');
    return s.length > 120 ? '${s.substring(0, 120)}…' : s;
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filteredUsers;
    final members = filtered
        .where((u) => u['onboarding_completed'] == true)
        .toList();
    final pending = filtered
        .where((u) => u['onboarding_completed'] != true)
        .toList();

    return UnfocusOnTap(
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: 64,
          titleSpacing: Navigator.of(context).canPop() ? 0 : 16,
          title: ScreenTitle('Team', count: _loading ? null : _users.length),
          actions: [
            MoreMenu(
              actions: [
                MenuAction('Refresh', LucideIcons.refresh_cw, _loadUsers),
              ],
            ),
            const SizedBox(width: 4),
          ],
        ),
        floatingActionButton: _canManageUsers
            ? AppFab(onPressed: _showInviteSheet, label: 'Invite')
            : null,
        body: _loading
            ? const SkeletonList()
            : _users.isEmpty
            ? EmptyState(
                title: 'No team members yet',
                message: 'Invite someone to help manage leads and clients.',
                icon: LucideIcons.users,
                action: _canManageUsers ? 'Invite a member' : null,
                onAction: _canManageUsers ? _showInviteSheet : null,
              )
            : Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
                    child: SearchField(
                      controller: _search,
                      hint: 'Search name or email',
                      onChanged: (_) => setState(() {}),
                      onClear: () => setState(() {}),
                    ),
                  ),
                  FilterBar(
                    title: 'Filter team',
                    groups: const [
                      FilterGroup(
                        key: 'role',
                        label: 'Role',
                        options: _roleOptions,
                      ),
                    ],
                    values: {'role': _roleFilter},
                    onChanged: (v) =>
                        setState(() => _roleFilter = v['role'] ?? 'all'),
                  ),
                  Expanded(
                    child: filtered.isEmpty
                        ? EmptyState(
                            title: 'No one matches',
                            message: 'Nothing matches this search or role.',
                            icon: LucideIcons.funnel_x,
                            action: 'Clear filters',
                            onAction: () {
                              _search.clear();
                              setState(() => _roleFilter = 'all');
                            },
                          )
                        : RefreshIndicator(
                            onRefresh: _loadUsers,
                            color: AppColors.accent,
                            backgroundColor: AppColors.card,
                            child: ListView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
                              children: [
                                if (members.isNotEmpty) ...[
                                  SectionHead(
                                    'Members · ${members.length}',
                                    padding: const EdgeInsets.fromLTRB(
                                      2,
                                      4,
                                      2,
                                      10,
                                    ),
                                  ),
                                  ListGroup(
                                    children: [
                                      for (final u in members) _row(u),
                                    ],
                                  ),
                                ],
                                if (pending.isNotEmpty) ...[
                                  SectionHead(
                                    'Pending invites · ${pending.length}',
                                    padding: members.isEmpty
                                        ? const EdgeInsets.fromLTRB(2, 4, 2, 10)
                                        : const EdgeInsets.fromLTRB(
                                            2,
                                            22,
                                            2,
                                            10,
                                          ),
                                  ),
                                  ListGroup(
                                    children: [
                                      for (final u in pending) _row(u),
                                    ],
                                  ),
                                ],
                              ],
                            ),
                          ),
                  ),
                ],
              ),
      ),
    );
  }

  Widget _row(Map<String, dynamic> u) {
    final id = u['id'] as String?;
    final onboarded = u['onboarding_completed'] == true;
    final name = (u['full_name'] as String?) ?? '';
    final email = (u['email'] as String?) ?? '';
    final role = (u['role'] as String?) ?? '';
    final busy = _changingRoleFor == id || _resendingFor == id;

    return ListRow(
      semanticLabel:
          '${_nameOf(u)}, ${_roleMeta(role).label}${onboarded ? '' : ', invite pending'}',
      onTap: () => _openMember(u),
      leading: Avatar(_nameOf(u)),
      title: _nameOf(u),
      subtitle: name.isNotEmpty ? email : null,
      trailing: busy
          ? const SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(strokeWidth: 2),
            )
          : RowEnd(
              top: StatusBadge(meta: _roleMeta(role)),
              bottom: !onboarded && _canManageUsers && id != null
                  ? GestureDetector(
                      onTap: () => _resendInvite(id),
                      child: Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          'Resend',
                          style: TextStyle(
                            color: AppColors.accent,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            fontFamily: 'Satoshi',
                          ),
                        ),
                      ),
                    )
                  : null,
            ),
    );
  }
}

// ── Member sheet ───────────────────────────────────────────────────────

class _MemberSheet extends StatelessWidget {
  const _MemberSheet({
    required this.user,
    required this.canManage,
    required this.canDelete,
    required this.onChangeRole,
    required this.onResend,
    required this.onDelete,
  });

  final Map<String, dynamic> user;
  final bool canManage;
  final bool canDelete;
  final VoidCallback onChangeRole;
  final VoidCallback? onResend;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final email = (user['email'] as String?) ?? '';
    final role = (user['role'] as String?) ?? '';
    final onboarded = user['onboarding_completed'] == true;
    final createdAt = user['created_at'] as String?;
    final perms = _rolePermissions[role] ?? const <String>[];

    return SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SheetGrabber(),
            Row(
              children: [
                Avatar(_nameOf(user), size: 52),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _nameOf(user),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppColors.text,
                          fontSize: 19,
                          fontWeight: FontWeight.w600,
                          fontFamily: 'Clash Display',
                        ),
                      ),
                      if (email.isNotEmpty && email != _nameOf(user))
                        Text(
                          email,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AppColors.textMuted,
                            fontSize: 13,
                            fontFamily: 'Satoshi',
                          ),
                        ),
                      const SizedBox(height: 6),
                      StatusBadge(meta: _statusMeta(onboarded)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            KvCard(
              rows: [
                ('Role', _roleMeta(role).label),
                (
                  'Status',
                  onboarded ? 'Account set up' : 'Waiting for first login',
                ),
                if (createdAt != null) ('Joined', Fmt.date(createdAt)),
              ],
            ),
            if (perms.isNotEmpty) ...[
              SectionHead(
                'What ${_roleMeta(role).label.toLowerCase()}s can do',
                padding: const EdgeInsets.fromLTRB(2, 18, 2, 8),
              ),
              for (final p in perms)
                Padding(
                  padding: const EdgeInsets.only(left: 2, bottom: 6),
                  child: Row(
                    children: [
                      Icon(
                        LucideIcons.check,
                        size: 15,
                        color: AppColors.emerald,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        p,
                        style: TextStyle(
                          color: AppColors.text,
                          fontSize: 13.5,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ],
                  ),
                ),
            ],
            if (canManage || canDelete) ...[
              const SizedBox(height: 14),
              ListGroup(
                flat: true,
                children: [
                  if (canManage && role.isNotEmpty)
                    ListRow(
                      leading: const IconTile(LucideIcons.shield),
                      title: 'Change role',
                      subtitle: _roleMeta(role).label,
                      chevron: true,
                      onTap: onChangeRole,
                    ),
                  if (!onboarded && canManage && onResend != null)
                    ListRow(
                      leading: const IconTile(LucideIcons.send),
                      title: 'Resend invite',
                      subtitle: 'Emails a new setup link',
                      onTap: onResend,
                    ),
                  if (canDelete)
                    ListRow(
                      leading: Icon(
                        LucideIcons.trash,
                        size: 20,
                        color: AppColors.red,
                      ),
                      title: 'Delete user',
                      titleColor: AppColors.red,
                      onTap: onDelete,
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

// ── Invite sheet ───────────────────────────────────────────────────────

class _InviteSheet extends StatefulWidget {
  const _InviteSheet({required this.onInvited});
  final VoidCallback onInvited;

  @override
  State<_InviteSheet> createState() => _InviteSheetState();
}

class _InviteSheetState extends State<_InviteSheet> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  String _role = 'admin';
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    super.dispose();
  }

  Future<void> _invite() async {
    if (!_formKey.currentState!.validate()) return;
    final name = _name.text.trim();
    final email = _email.text.trim();

    setState(() => _busy = true);
    try {
      await ApiClient.instance.usersInvite({
        'name': name,
        'email': email,
        'role': _role,
      });
      if (!mounted) return;
      Toast.success(context, 'Invitation sent');
      widget.onInvited();
    } catch (err) {
      if (mounted) {
        final s = err.toString().replaceFirst('Exception: ', '');
        Toast.error(context, s.length > 120 ? '${s.substring(0, 120)}…' : s);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SheetGrabber(),
              Text(
                'Invite a team member',
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                  fontFamily: 'Clash Display',
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'They get an email with a password to sign in.',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 13,
                  fontFamily: 'Satoshi',
                ),
              ),
              const SizedBox(height: 18),
              LabeledTextField(
                controller: _name,
                label: 'Full name',
                hint: 'e.g. Aisha Khan',
                required: true,
                enabled: !_busy,
              ),
              LabeledTextField(
                controller: _email,
                label: 'Email',
                hint: 'name@company.com',
                keyboard: TextInputType.emailAddress,
                textInputAction: TextInputAction.done,
                enabled: !_busy,
                validator: (v) {
                  final t = (v ?? '').trim();
                  if (t.isEmpty) return 'Email is required';
                  return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(t)
                      ? null
                      : 'Enter a valid email';
                },
              ),
              LabeledField(
                label: 'Role',
                child: Column(
                  children: [
                    for (final r in _roleOrder)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: _RoleOption(
                          role: r,
                          selected: _role == r,
                          onTap: _busy
                              ? () {}
                              : () => setState(() => _role = r),
                        ),
                      ),
                  ],
                ),
              ),
              AccentButton(
                onPressed: _busy ? null : _invite,
                child: _busy
                    ? SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: AppColors.onAccent,
                        ),
                      )
                    : const Text('Send invite'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
