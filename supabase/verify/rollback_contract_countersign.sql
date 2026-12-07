-- Rollback for 20261207000003_contract_countersign. Drops countersignature columns only.
-- Contracts already 'completed' must be set back to 'signed' first, or the old check constraint fails.
update public.contracts set status = 'signed' where status = 'completed';
alter table public.contracts drop constraint if exists contracts_status_check;
alter table public.contracts add constraint contracts_status_check
  check (status in ('sent', 'viewed', 'signed', 'declined', 'voided'));
alter table public.contracts
  drop column if exists completed_pdf_path,
  drop column if exists completed_pdf_sha256,
  drop column if exists countersigned_at,
  drop column if exists countersigned_by;
