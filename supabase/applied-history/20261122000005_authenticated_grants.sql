-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- Make the signed-in (authenticated) table grants explicit. Row-level policies still decide who sees or changes
-- which rows. Staging was missing these grants, so signed-in admin and mobile users got "permission denied".
-- Production normally has them from platform defaults; this makes the result the same everywhere and is safe to
-- re-run (granting an existing privilege does nothing).
-- Anonymous grants are NOT changed here.

begin;

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.leads, public.clients, public.proposals, public.invoices,
  public.projects, public.bank_accounts, public.reviews, public.sent_emails to authenticated;

-- user_roles: signed-in users may only READ (own row via policy). Writes go through the service role / RPC.
grant select on public.user_roles to authenticated;

-- fcm_tokens: signed-in users manage their own rows (policy enforces own-row).
grant select, insert, update, delete on public.fcm_tokens to authenticated;

commit;
