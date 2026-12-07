-- PROPOSED (not in supabase/migrations on purpose). Role-based RLS, file 2: leads, reviews, sent_emails.
-- Requires 01_role_based_policies.sql (public.app_has_permission). Reverse: 02_leads_and_remaining_rollback.sql.
-- Apply to the test project first; production only with approval.
--
-- Before (state after the 2026-11-22 containment, supabase/applied-history/20261122000004 and 000014):
--   leads       select / update / delete   to authenticated using (auth.role() = 'authenticated')
--   reviews     select / update / delete   to authenticated using (auth.role() = 'authenticated')
--   sent_emails "Authenticated can manage sent_emails" FOR ALL using (auth.role() = 'authenticated')
-- Any signed-in account, with or without a user_roles row, could read and change these rows through PostgREST.
-- After: select needs app_has_permission('view'); insert / update / delete need app_has_permission('write').
--
-- Not touched (already role-based or intentionally not "any signed-in user"):
--   leads insert ("staff insert leads", admin/superadmin), lead_activities, user_roles, lead-hunter tables,
--   invoice_payments, fcm_tokens own-row policy, storage.objects email-attachments (not a public table; see report).
-- Public forms (createLead, createReview) write with the service role, which bypasses RLS: unaffected.
-- reviews has no insert policy for signed-in users (the anon one was dropped in 20261122000014): unchanged.

begin;

-- leads: insert stays as is.
drop policy if exists "Authenticated users can view leads" on public.leads;
drop policy if exists "Authenticated users can update leads" on public.leads;
drop policy if exists "Authenticated users can delete leads" on public.leads;

create policy "Staff with view can read leads" on public.leads
  for select to authenticated using ((select public.app_has_permission('view')));
create policy "Staff with write can update leads" on public.leads
  for update to authenticated
  using ((select public.app_has_permission('write')))
  with check ((select public.app_has_permission('write')));
create policy "Staff with write can delete leads" on public.leads
  for delete to authenticated using ((select public.app_has_permission('write')));

-- reviews: no insert policy for signed-in users, none added.
drop policy if exists "Authenticated users can view all reviews" on public.reviews;
drop policy if exists "Authenticated users can update reviews" on public.reviews;
drop policy if exists "Authenticated users can delete reviews" on public.reviews;

create policy "Staff with view can read reviews" on public.reviews
  for select to authenticated using ((select public.app_has_permission('view')));
create policy "Staff with write can update reviews" on public.reviews
  for update to authenticated
  using ((select public.app_has_permission('write')))
  with check ((select public.app_has_permission('write')));
create policy "Staff with write can delete reviews" on public.reviews
  for delete to authenticated using ((select public.app_has_permission('write')));

-- sent_emails: one FOR ALL policy becomes four.
drop policy if exists "Authenticated can manage sent_emails" on public.sent_emails;

create policy "Staff with view can read sent_emails" on public.sent_emails
  for select to authenticated using ((select public.app_has_permission('view')));
create policy "Staff with write can insert sent_emails" on public.sent_emails
  for insert to authenticated with check ((select public.app_has_permission('write')));
create policy "Staff with write can update sent_emails" on public.sent_emails
  for update to authenticated
  using ((select public.app_has_permission('write')))
  with check ((select public.app_has_permission('write')));
create policy "Staff with write can delete sent_emails" on public.sent_emails
  for delete to authenticated using ((select public.app_has_permission('write')));

commit;
