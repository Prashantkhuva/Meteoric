import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme.dart';
import '../../shared/widgets/common.dart';
import '../clients/client_form_screen.dart';
import '../email/compose_email_screen.dart';
import '../invoices/invoice_form_screen.dart';
import '../leads/lead_form_screen.dart';
import '../projects/project_form_screen.dart';
import '../proposals/proposal_form_screen.dart';

/// The "+" in the navigation: six things to start.
Future<void> showCreateSheet(BuildContext context) async {
  final screen = await showAppSheet<Widget>(
    context: context,
    builder: (_) => const _CreateSheet(),
  );
  if (screen != null && context.mounted) {
    await Navigator.of(context).push(AppMotion.page<Object?>(screen));
  }
}

class _CreateSheet extends StatelessWidget {
  const _CreateSheet();

  static const _tiles = <(IconData, String, Widget)>[
    (LucideIcons.user_plus, 'Lead', LeadFormScreen()),
    (LucideIcons.file_text, 'Proposal', ProposalFormScreen()),
    (LucideIcons.receipt, 'Invoice', InvoiceFormScreen()),
    (LucideIcons.building, 'Client', ClientFormScreen()),
    (LucideIcons.folder_plus, 'Project', ProjectFormScreen()),
    (LucideIcons.mail, 'Email', ComposeEmailScreen()),
  ];

  @override
  Widget build(BuildContext context) {
    Widget tile((IconData, String, Widget) t) => Expanded(
      child: Semantics(
        button: true,
        label: 'New ${t.$2.toLowerCase()}',
        excludeSemantics: true,
        child: Pressable(
          onPressed: () {
            Haptic.tap();
            Navigator.of(context).pop(t.$3);
          },
          child: Container(
            constraints: const BoxConstraints(minHeight: 104),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
            decoration: BoxDecoration(
              color: AppColors.overlay,
              borderRadius: BorderRadius.circular(22),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Icon(t.$1, size: 21, color: AppColors.text),
                const SizedBox(height: 16),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    t.$2,
                    style: TextStyle(
                      color: AppColors.text,
                      fontSize: 16,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    return SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              header: true,
              child: Text(
                'Create',
                style: AppText.display(
                  TextStyle(color: AppColors.text, fontSize: 24),
                  tabular: false,
                ),
              ),
            ),
            const SizedBox(height: 18),
            for (var r = 0; r < 2; r++) ...[
              if (r > 0) const SizedBox(height: 8),
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var c = 0; c < 3; c++) ...[
                      if (c > 0) const SizedBox(width: 8),
                      tile(_tiles[r * 3 + c]),
                    ],
                  ],
                ),
              ),
            ],
            const SizedBox(height: 12),
            GhostButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Close'),
            ),
          ],
        ),
      ),
    );
  }
}
