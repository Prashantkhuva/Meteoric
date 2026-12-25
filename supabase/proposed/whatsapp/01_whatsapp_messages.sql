-- PROPOSED (not in supabase/migrations on purpose). WhatsApp message log, file 1.
-- Reverse: 01_whatsapp_messages_rollback.sql. Apply to the test project first; production only with approval.
--
-- Needs public.app_has_permission(text) from supabase/proposed/rls-role-based/01_role_based_policies.sql
-- (already applied on production and test).
--
-- One row per WhatsApp message, in or out. The webhook writes with the service role (bypasses RLS).
-- Signed-in staff read with "view" and write with "write", the same rules as the other admin tables.
-- No delete policy: the message log is append-only for staff.
-- lead_id and client_id are "on delete set null" so deleting a lead or client never blocks on this table.

begin;

create table public.whatsapp_messages (
  id bigint generated always as identity primary key,
  wa_message_id text unique,
  direction text not null check (direction in ('inbound', 'outbound')),
  wa_id text not null,
  message_type text not null default 'text',
  body text,
  status text not null default 'received'
    check (status in ('received', 'accepted', 'sent', 'delivered', 'read', 'failed')),
  error_code text,
  lead_id bigint references public.leads (id) on delete set null,
  client_id bigint references public.clients (id) on delete set null,
  sent_by uuid,
  created_at timestamptz not null default now()
);

-- Thread view and the 24-hour window check both read one customer's newest messages.
create index whatsapp_messages_wa_id_created_idx
  on public.whatsapp_messages (wa_id, created_at desc);

alter table public.whatsapp_messages enable row level security;

create policy "Staff can view whatsapp messages"
  on public.whatsapp_messages for select to authenticated
  using ((select public.app_has_permission('view')));

create policy "Staff can insert whatsapp messages"
  on public.whatsapp_messages for insert to authenticated
  with check ((select public.app_has_permission('write')));

create policy "Staff can update whatsapp messages"
  on public.whatsapp_messages for update to authenticated
  using ((select public.app_has_permission('write')))
  with check ((select public.app_has_permission('write')));

commit;
