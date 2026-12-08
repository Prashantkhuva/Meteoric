-- Countersignature (additive). Rollback: supabase/verify/rollback_contract_countersign.sql
alter table public.contracts
  add column if not exists completed_pdf_path text,
  add column if not exists completed_pdf_sha256 text,
  add column if not exists countersigned_at timestamptz,
  add column if not exists countersigned_by text;

alter table public.contracts drop constraint if exists contracts_status_check;
alter table public.contracts add constraint contracts_status_check
  check (status in ('sent', 'viewed', 'signed', 'completed', 'declined', 'voided'));
