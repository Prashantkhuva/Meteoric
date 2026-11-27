-- Least-privilege fix for user_roles and fcm_tokens RLS.
-- REVIEW BEFORE APPLYING. Not applied anywhere yet. See docs/security-fixes-2026-11.md.
--
-- Problem 1 (user_roles): 20260825000003 let ANY authenticated user insert/update/
--   delete ANY row. Anyone with a login could call the Supabase REST API with their
--   own token and make themselves superadmin (or strip others' roles).
-- Problem 2 (fcm_tokens): policy "Service role can manage all FCM tokens" is
--   `for all using (true)` with no `to <role>`, so it applies to EVERY role including
--   anon: anyone holding the public anon key could read/overwrite/delete all device
--   tokens. (service_role bypasses RLS anyway, so that policy was never needed.)
--
-- Who still writes legitimately (verified in code):
--   * Web admin  -> app/admin/actions.ts uses the service-role client (bypasses RLS).
--   * Mobile app -> RPC public.set_user_role (security definer, superadmin check inside)
--                   and reads only its OWN user_roles row (SELECT policy kept).
--   * Mobile FCM -> upserts/deletes its OWN tokens via the user's JWT (own-row policy kept).
--
-- ROLLBACK: supabase/verify/rollback_20261121000001.sql

begin;

-- user_roles ----------------------------------------------------------------
do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'user_roles'
  loop
    execute format('drop policy if exists %I on public.user_roles', pol.policyname);
  end loop;
end $$;

alter table public.user_roles enable row level security;

-- Read own row only (web proxy + mobile use this to learn their role).
create policy "user_roles_select_own"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policies: with RLS on, that means denied for
-- anon/authenticated. Belt and braces: also remove the table privileges.
revoke insert, update, delete, truncate on public.user_roles from anon, authenticated;
revoke all on public.user_roles from anon;

-- fcm_tokens ----------------------------------------------------------------
drop policy if exists "Service role can manage all FCM tokens" on public.fcm_tokens;
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;

create policy "Users can manage own FCM tokens"
  on public.fcm_tokens for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public.fcm_tokens from anon;

-- Account switching: when user B logs in on a device whose token row still belongs to user A
-- (A never signed out cleanly), B's upsert would hit A's row, which B cannot see, and fail
-- (proven in local test). A token identifies ONE device, so the newest login owns it: drop
-- the stale row for the same token before B's insert. Needs no mobile app change.
-- Trust model: the token string itself is the proof (see docs/staging-test-plan.md, section 5).
create or replace function public.fcm_tokens_claim()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Only act for a caller registering the token for THEMSELVES. A spoofed user_id (or a call with
  -- no JWT) falls through; the table's WITH CHECK then rejects it and nothing is deleted.
  if new.user_id is not distinct from auth.uid() then
    delete from public.fcm_tokens where token = new.token and user_id <> new.user_id;
  end if;
  return new;
end $$;
revoke execute on function public.fcm_tokens_claim() from public, anon, authenticated;

drop trigger if exists fcm_tokens_claim on public.fcm_tokens;
create trigger fcm_tokens_claim before insert on public.fcm_tokens
  for each row execute function public.fcm_tokens_claim();

commit;
