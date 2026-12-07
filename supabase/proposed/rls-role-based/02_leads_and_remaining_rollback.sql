-- PROPOSED ROLLBACK for 02_leads_and_remaining.sql. Restores the exact broad policies from
-- supabase/applied-history/20261122000004_restore_authenticated_policies.sql (any signed-in user).
-- Does not drop public.app_has_permission: file 01 owns it.

begin;

drop policy if exists "Staff with view can read leads" on public.leads;
drop policy if exists "Staff with write can update leads" on public.leads;
drop policy if exists "Staff with write can delete leads" on public.leads;
drop policy if exists "Authenticated users can view leads" on public.leads;
create policy "Authenticated users can view leads" on public.leads for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update leads" on public.leads;
create policy "Authenticated users can update leads" on public.leads for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete leads" on public.leads;
create policy "Authenticated users can delete leads" on public.leads for delete to authenticated using (auth.role() = 'authenticated');

drop policy if exists "Staff with view can read reviews" on public.reviews;
drop policy if exists "Staff with write can update reviews" on public.reviews;
drop policy if exists "Staff with write can delete reviews" on public.reviews;
drop policy if exists "Authenticated users can view all reviews" on public.reviews;
create policy "Authenticated users can view all reviews" on public.reviews for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update reviews" on public.reviews;
create policy "Authenticated users can update reviews" on public.reviews for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete reviews" on public.reviews;
create policy "Authenticated users can delete reviews" on public.reviews for delete to authenticated using (auth.role() = 'authenticated');

drop policy if exists "Staff with view can read sent_emails" on public.sent_emails;
drop policy if exists "Staff with write can insert sent_emails" on public.sent_emails;
drop policy if exists "Staff with write can update sent_emails" on public.sent_emails;
drop policy if exists "Staff with write can delete sent_emails" on public.sent_emails;
drop policy if exists "Authenticated can manage sent_emails" on public.sent_emails;
create policy "Authenticated can manage sent_emails" on public.sent_emails for all to authenticated using (auth.role() = 'authenticated');

commit;
