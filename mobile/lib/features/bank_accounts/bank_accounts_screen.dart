import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/data_cache.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/skeleton.dart';
import '../../shared/widgets/error_views.dart';
import 'bank_account_form_screen.dart';

class BankAccountsScreen extends StatefulWidget {
  const BankAccountsScreen({super.key});

  @override
  State<BankAccountsScreen> createState() => _BankAccountsScreenState();
}

class _BankAccountsScreenState extends State<BankAccountsScreen> {
  List<Map<String, dynamic>> _accounts = [];
  bool _loading = true;
  Object? _error;
  final _searchCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> get _filtered {
    final q = _searchCtrl.text.trim().toLowerCase();
    if (q.isEmpty) return _accounts;
    return _accounts.where((a) {
      final label = (a['label'] ?? '').toString().toLowerCase();
      final bank = (a['bank_name'] ?? '').toString().toLowerCase();
      final holder = (a['account_holder'] ?? '').toString().toLowerCase();
      return label.contains(q) || bank.contains(q) || holder.contains(q);
    }).toList();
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
          _accounts = ((res['data'] as List?) ?? const [])
              .map((e) => (e as Map).cast<String, dynamic>())
              .toList();
          _loading = false;
        });
      }

      final (cached, _) = await DataCache.instance.getOrFetch(
        key: 'bank_accounts',
        fetch: ApiClient.instance.bankAccountsList,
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

  Future<void> _delete(Map<String, dynamic> account) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Delete this account?',
      message:
          '"${_title(account)}" is removed from invoices. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    );
    if (!ok) return;

    try {
      await ApiClient.instance.bankAccountDelete(
        (account['id'] as num).toInt(),
      );
      if (!mounted) return;
      DataCache.instance.invalidate('bank_accounts');
      _snack('Bank account deleted');
      _load(silent: true);
    } catch (err) {
      if (mounted) _snack(err.toString(), isError: true);
    }
  }

  void _snack(String msg, {bool isError = false}) =>
      isError ? Toast.error(context, msg) : Toast.success(context, msg);

  Future<void> _openForm({Map<String, dynamic>? account}) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => BankAccountFormScreen(account: account),
      ),
    );
    if (!mounted) return;
    if (changed == true) {
      DataCache.instance.invalidate('bank_accounts');
      _load(silent: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return UnfocusOnTap(
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: 64,
          titleSpacing: Navigator.of(context).canPop() ? 0 : 16,
          title: ScreenTitle(
            'Bank accounts',
            count: _loading ? null : _accounts.length,
          ),
          actions: [
            MoreMenu(
              actions: [MenuAction('Refresh', LucideIcons.refresh_cw, _load)],
            ),
            const SizedBox(width: 4),
          ],
        ),
        body: _buildBody(),
        floatingActionButton: AppFab(
          onPressed: _openForm,
          label: 'Add account',
        ),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) return const SkeletonList();
    if (_error != null) return ErrorStateView(error: _error, onRetry: _load);
    if (_accounts.isEmpty) {
      return EmptyState(
        title: 'No bank accounts yet',
        message: 'Add the account clients pay into. It shows on invoices.',
        icon: LucideIcons.landmark,
        action: 'Add an account',
        onAction: _openForm,
      );
    }

    final rows = _filtered;
    return Column(
      children: [
        if (_accounts.length > 3)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
            child: SearchField(
              controller: _searchCtrl,
              hint: 'Search label, bank, holder',
              onChanged: (_) => setState(() {}),
              onClear: () => setState(_searchCtrl.clear),
            ),
          ),
        Expanded(
          child: rows.isEmpty
              ? const EmptyState(
                  title: 'No accounts match',
                  message: 'Try a different label, bank or holder name.',
                  icon: LucideIcons.search_x,
                )
              : RefreshIndicator(
                  onRefresh: _load,
                  color: AppColors.accent,
                  backgroundColor: AppColors.card,
                  child: ListView.separated(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                    itemCount: rows.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (context, i) => EntranceFade(
                      index: i,
                      child: _AccountCard(
                        account: rows[i],
                        onEdit: () => _openForm(account: rows[i]),
                        onDelete: () => _delete(rows[i]),
                      ),
                    ),
                  ),
                ),
        ),
      ],
    );
  }
}

String _title(Map<String, dynamic> a) {
  final label = '${a['label'] ?? ''}'.trim();
  if (label.isNotEmpty) return label;
  final bank = '${a['bank_name'] ?? ''}'.trim();
  return bank.isNotEmpty ? bank : 'Bank account';
}

String _str(dynamic v) => v == null ? '' : '$v'.trim();

String _masked(String number) {
  final digits = number.replaceAll(RegExp(r'\s'), '');
  if (digits.length <= 4) return digits;
  return '••••  ${digits.substring(digits.length - 4)}';
}

class _AccountCard extends StatelessWidget {
  const _AccountCard({
    required this.account,
    required this.onEdit,
    required this.onDelete,
  });

  final Map<String, dynamic> account;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final isDefault = account['is_default'] == true;
    final bank = _str(account['bank_name']);
    final holder = _str(account['account_holder']);
    final number = _str(account['account_number']);
    final iban = _str(account['iban']);
    final currency = _str(account['currency']);
    final details = <(String, String)>[
      if (_str(account['swift']).isNotEmpty) ('SWIFT', _str(account['swift'])),
      if (_str(account['routing_number']).isNotEmpty)
        ('Routing', _str(account['routing_number'])),
      if (_str(account['upi_id']).isNotEmpty) ('UPI', _str(account['upi_id'])),
    ];
    final shown = number.isNotEmpty ? number : iban;

    return Semantics(
      button: true,
      label:
          '${_title(account)}${isDefault ? ', default' : ''}, ending ${shown.length >= 4 ? shown.substring(shown.length - 4) : shown}',
      child: Material(
        color: AppColors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(
            color: isDefault
                ? AppColors.accent.withValues(alpha: 0.35)
                : AppColors.border,
          ),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onEdit,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 6, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const IconTile(LucideIcons.landmark),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _title(account),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppColors.text,
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              fontFamily: 'Satoshi',
                            ),
                          ),
                          if (bank.isNotEmpty || holder.isNotEmpty)
                            Text(
                              [
                                bank,
                                holder,
                              ].where((e) => e.isNotEmpty).toSet().join(' · '),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: AppColors.textMuted,
                                fontSize: 12.5,
                                fontFamily: 'Satoshi',
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (isDefault) const _DefaultBadge(),
                    MoreMenu(
                      actions: [
                        MenuAction('Edit account', LucideIcons.pencil, onEdit),
                        MenuAction(
                          'Delete account',
                          LucideIcons.trash,
                          onDelete,
                          destructive: true,
                          dividerBefore: true,
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Padding(
                  padding: const EdgeInsets.only(right: 10),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Expanded(
                        child: Text(
                          shown.isEmpty ? 'No account number' : _masked(shown),
                          style: TextStyle(
                            color: shown.isEmpty
                                ? AppColors.textFaint
                                : AppColors.text,
                            fontSize: shown.isEmpty ? 13 : 20,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 1.2,
                            fontFamily: 'Clash Display',
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ),
                      if (currency.isNotEmpty)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 9,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.overlay,
                            borderRadius: AppRadius.pillAll,
                          ),
                          child: Text(
                            currency,
                            style: TextStyle(
                              color: AppColors.textMuted,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              fontFamily: 'Satoshi',
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                if (details.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 14,
                    runSpacing: 4,
                    children: [
                      for (final (k, v) in details)
                        Text.rich(
                          TextSpan(
                            text: '$k ',
                            style: TextStyle(color: AppColors.textFaint),
                            children: [
                              TextSpan(
                                text: v,
                                style: TextStyle(color: AppColors.textMuted),
                              ),
                            ],
                          ),
                          style: const TextStyle(
                            fontSize: 12,
                            fontFamily: 'Satoshi',
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _DefaultBadge extends StatelessWidget {
  const _DefaultBadge();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: AppColors.accentSoft,
        borderRadius: AppRadius.pillAll,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(LucideIcons.star, size: 11, color: AppColors.accent),
          const SizedBox(width: 4),
          Text(
            'Default',
            style: TextStyle(
              color: AppColors.accent,
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              fontFamily: 'Satoshi',
            ),
          ),
        ],
      ),
    );
  }
}
