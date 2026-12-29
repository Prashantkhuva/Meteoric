-- Owner reminders for unsigned and uncountersigned contracts. Additive: the check only gains two values.
-- Rollback: re-add the constraint without 'contract_unsigned' and 'contract_countersign'
-- (delete any rows of those types first).

alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'new_lead', 'new_booking', 'payment_received', 'invoice_overdue', 'lead_follow_up',
    'contract_unsigned', 'contract_countersign'
  ));
