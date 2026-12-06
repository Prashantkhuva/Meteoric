-- Stage payments: an invoice can be paid in several installments, and a
-- project is linked to the invoice(s) that bill it.
-- Additive only: new table + nullable column. No existing rows change.

create table if not exists public.invoice_payments (
  id bigint generated always as identity primary key,
  invoice_id bigint not null references public.invoices(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_at timestamptz not null default now(),
  method text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists invoice_payments_invoice_id_idx
  on public.invoice_payments(invoice_id);

alter table public.invoice_payments enable row level security;

create policy "Staff with view can read invoice_payments"
  on public.invoice_payments for select to authenticated
  using ((select app_has_permission('view'::text)));

create policy "Staff with write can insert invoice_payments"
  on public.invoice_payments for insert to authenticated
  with check ((select app_has_permission('write'::text)));

create policy "Staff with write can update invoice_payments"
  on public.invoice_payments for update to authenticated
  using ((select app_has_permission('write'::text)));

create policy "Staff with write can delete invoice_payments"
  on public.invoice_payments for delete to authenticated
  using ((select app_has_permission('write'::text)));

alter table public.invoices
  add column if not exists project_id bigint
    references public.projects(id) on delete set null;

create index if not exists invoices_project_id_idx
  on public.invoices(project_id);
