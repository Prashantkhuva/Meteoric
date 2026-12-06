-- Rollback for 20261205000001_invoice_payments_stage_billing.sql
-- Drops only what that migration added. Payments recorded after the
-- migration are lost on rollback: export invoice_payments first if needed.
drop index if exists public.invoices_project_id_idx;
alter table public.invoices drop column if exists project_id;
drop table if exists public.invoice_payments;
