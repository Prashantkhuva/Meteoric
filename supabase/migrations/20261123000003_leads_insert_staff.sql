-- Restore adding leads for admin and superadmin.
-- The containment (20261122000014) removed "Anyone can insert leads", and no signed-in insert policy
-- replaced it, so the admin app's add-lead action was refused by RLS (42501) for every signed-in user.
-- Public lead forms and the Notion integration use the service role, which bypasses RLS, so they are
-- unaffected. Speakers and accounts without a role stay read-only, as the app's permissions define.

begin;

drop policy if exists "staff insert leads" on public.leads;
create policy "staff insert leads" on public.leads
  for insert to authenticated
  with check (exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')
  ));

commit;
