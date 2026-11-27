-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- CONTAINMENT for live public access. Smallest change that keeps the CURRENTLY DEPLOYED code working.
--
-- Keeps (needed by production code as deployed today):
--   * anon INSERT on leads, clients, reviews      -> public contact form, review form
--   * anon SELECT on approved reviews only         -> testimonials
--   * anon EXECUTE on share-link RPCs              -> invoice / proposal share pages
--   * authenticated policies on business tables    -> admin panel and mobile app (signed-in users)
--   * user_roles own-row SELECT and FCM own-row    -> mobile role check and push registration
--
-- Removes:
--   * any policy that applies to anon/public for SELECT, UPDATE, DELETE or ALL on business tables
--   * anon read of pending reviews and of reviewer emails (only approved rows stay visible)
--   * all anon access to fcm_tokens and user_roles
--   * anon write access to user_roles
--   * anon EXECUTE on list_users_with_roles, set_user_role, decision_accuracy
--
-- NOT in this file (needs code deploy first): removing the reviewer email column from the testimonial query,
-- and making signed-in users staff-only. See docs/production-containment.md.
-- ROLLBACK: supabase/verify/rollback_20261122000002_containment.sql

begin;

-- 1. Drop public/anon policies that allow read, update or delete on business tables.
do $$
declare
  t text;
  pol record;
begin
  foreach t in array array['leads','clients','proposals','invoices','projects','bank_accounts','reviews','sent_emails','fcm_tokens','user_roles']
  loop
    for pol in
      select policyname, cmd, roles from pg_policies
      where schemaname = 'public' and tablename = t
    loop
      if (pol.roles @> array['public']::name[] or pol.roles @> array['anon']::name[])
         and pol.cmd in ('SELECT', 'UPDATE', 'DELETE', 'ALL') then
        execute format('drop policy if exists %I on public.%I', pol.policyname, t);
      end if;
    end loop;
  end loop;
end $$;

-- 2. user_roles: any policy applying to public/anon (including the select-own policy) is dropped above.
--    Recreate own-row read for signed-in users only. Writes happen only via service role or the set_user_role RPC.
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles for select to authenticated
  using (user_id = auth.uid());
revoke insert, update, delete, truncate on public.user_roles from anon, authenticated;
revoke all on public.user_roles from anon;

-- 3. fcm_tokens: own-row management for signed-in users only (mobile push registration).
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.fcm_tokens from anon;

-- 4. reviews: anon may read approved reviews only. Pending reviews never leave the database.
drop policy if exists "Anyone can view approved reviews" on public.reviews;
create policy "Anyone can view approved reviews" on public.reviews for select to anon, authenticated
  using (status = 'approved');

-- 5. Anon may still submit leads, clients and reviews (current contact and review forms need it).
--    Those insert policies are left as they are (with check (true)).

-- 6. Anon must not run the staff/roles RPCs. Signed-in mobile users keep them.
revoke execute on function public.list_users_with_roles() from anon;
revoke execute on function public.set_user_role(uuid, text) from anon;
do $$
begin
  if exists (select 1 from pg_proc where proname = 'decision_accuracy') then
    execute 'revoke execute on function public.decision_accuracy() from anon';
  end if;
end $$;

-- 7. Anon read/update/delete grants on business tables (RLS would block these anyway; this is defence in depth).
revoke select, update, delete on public.leads, public.clients, public.proposals, public.invoices,
  public.projects, public.bank_accounts, public.sent_emails from anon;

commit;
