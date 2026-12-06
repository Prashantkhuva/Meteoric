import 'package:flutter/material.dart';

import '../core/theme.dart';
export '../core/theme.dart' show AppRadius, AppSpacing, AppShadows;

class StatusMeta {
  const StatusMeta(this.label, this.color);
  final String label;
  final Color color;
}

/// Status maps mirroring `src/lib/admin-validation.js` on the web side.
class Status {
  static Map<String, StatusMeta> get leads => {
    'inquiry': StatusMeta('Inquiry', AppColors.sky),
    'discovery': StatusMeta('Discovery', AppColors.violet),
    'proposal': StatusMeta('Proposal', AppColors.amber),
    'in_progress': StatusMeta('In Progress', AppColors.accent),
    'completed': StatusMeta('Completed', AppColors.emerald),
    'lost': StatusMeta('Lost', AppColors.red),
  };

  static Map<String, StatusMeta> get clients => {
    'onboarding': StatusMeta('Onboarding', AppColors.sky),
    'active': StatusMeta('Active', AppColors.emerald),
    'at_risk': StatusMeta('At Risk', AppColors.amber),
    'inactive': StatusMeta('Inactive', AppColors.textMuted),
    'churned': StatusMeta('Churned', AppColors.red),
  };

  static Map<String, StatusMeta> get proposals => {
    'draft': StatusMeta('Draft', AppColors.textMuted),
    'sent': StatusMeta('Sent', AppColors.sky),
    'viewed': StatusMeta('Viewed', AppColors.violet),
    'accepted': StatusMeta('Accepted', AppColors.emerald),
    'rejected': StatusMeta('Rejected', AppColors.red),
  };

  static Map<String, StatusMeta> get invoices => {
    'draft': StatusMeta('Draft', AppColors.textMuted),
    'sent': StatusMeta('Sent', AppColors.sky),
    'paid': StatusMeta('Paid', AppColors.emerald),
    'partial': StatusMeta('Partly paid', AppColors.amber),
    'overdue': StatusMeta('Overdue', AppColors.red),
    'cancelled': StatusMeta('Cancelled', AppColors.textFaint),
  };

  static Map<String, StatusMeta> get projects => {
    'planning': StatusMeta('Planning', AppColors.textMuted),
    'in_progress': StatusMeta('In Progress', AppColors.accent),
    'review': StatusMeta('Review', AppColors.violet),
    'completed': StatusMeta('Completed', AppColors.emerald),
    'on_hold': StatusMeta('On Hold', AppColors.amber),
    'cancelled': StatusMeta('Cancelled', AppColors.red),
  };

  static Map<String, StatusMeta> get reviews => {
    'pending': StatusMeta('Pending', AppColors.amber),
    'approved': StatusMeta('Approved', AppColors.emerald),
    'rejected': StatusMeta('Rejected', AppColors.red),
  };

  static Map<String, StatusMeta> get bookings => {
    'accepted': StatusMeta('Accepted', AppColors.emerald),
    'pending': StatusMeta('Pending', AppColors.amber),
    'rejected': StatusMeta('Rejected', AppColors.red),
    'cancelled': StatusMeta('Cancelled', AppColors.textFaint),
    'awaiting': StatusMeta('Awaiting', AppColors.amber),
  };

  static Map<String, StatusMeta> get leadSources => {
    'website': StatusMeta('Website', AppColors.sky),
    'cal.com': StatusMeta('Cal.com', AppColors.violet),
    'manual': StatusMeta('Manual', AppColors.textMuted),
    'csv_import': StatusMeta('CSV', AppColors.amber),
    'whatsapp': StatusMeta('WhatsApp', AppColors.emerald),
    'other': StatusMeta('Other', AppColors.textMuted),
  };

  static StatusMeta get(Map<String, StatusMeta> map, String? value) {
    return map[value] ?? StatusMeta('Unknown', AppColors.textMuted);
  }
}

/// Status pill: tinted fill, leading dot, sentence case (mockup `.pill`).
class StatusBadge extends StatelessWidget {
  const StatusBadge({super.key, required this.meta, this.dot = true});

  final StatusMeta meta;
  final bool dot;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 22,
      padding: const EdgeInsets.symmetric(horizontal: 9),
      decoration: BoxDecoration(
        color: meta.color.withValues(alpha: 0.1),
        borderRadius: AppRadius.pillAll,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (dot) ...[
            Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(
                color: meta.color,
                shape: BoxShape.circle,
              ),
            ),
            const SizedBox(width: 5),
          ],
          Text(
            meta.label,
            maxLines: 1,
            style: TextStyle(
              color: meta.color,
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              height: 1.1,
              fontFamily: 'Satoshi',
            ),
          ),
        ],
      ),
    );
  }
}
