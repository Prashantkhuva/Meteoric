import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../shared/widgets/common.dart' show StatusPill;
export '../core/theme.dart' show AppRadius, AppSpacing;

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
    'sent': StatusMeta('Sent', AppColors.amber),
    'viewed': StatusMeta('Viewed', AppColors.amber),
    'accepted': StatusMeta('Accepted', AppColors.emerald),
    'rejected': StatusMeta('Rejected', AppColors.red),
  };

  static Map<String, StatusMeta> get invoices => {
    'draft': StatusMeta('Draft', AppColors.textMuted),
    'sent': StatusMeta('Sent', AppColors.amber),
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
    'website': StatusMeta('Website', AppColors.textMuted),
    'cal.com': StatusMeta('Cal.com', AppColors.textMuted),
    'manual': StatusMeta('Manual', AppColors.textMuted),
    'csv_import': StatusMeta('CSV', AppColors.textMuted),
    'whatsapp': StatusMeta('WhatsApp', AppColors.textMuted),
    'other': StatusMeta('Other', AppColors.textMuted),
  };

  static StatusMeta get(Map<String, StatusMeta> map, String? value) {
    return map[value] ?? StatusMeta('Unknown', AppColors.textMuted);
  }
}

/// A record's status as a coloured dot and word.
class StatusBadge extends StatelessWidget {
  const StatusBadge({super.key, required this.meta, this.dot = true});

  final StatusMeta meta;
  final bool dot;

  @override
  Widget build(BuildContext context) =>
      StatusPill(label: meta.label, color: meta.color, dot: dot);
}
