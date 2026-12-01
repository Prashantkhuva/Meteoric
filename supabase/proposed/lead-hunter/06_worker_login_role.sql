-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter Phase 2, file 6. Draft: not applied anywhere yet.
-- Login role for the Python worker. It is a member of lead_hunter_worker (file 04) and has no privilege of its own.
--
-- What it is:
--   * lh_worker_login: LOGIN, no superuser, no bypass of RLS, no create role or database, NOINHERIT.
--   * No password in this file. The owner sets it by hand, outside git, after this file is applied.
--   * Member of lead_hunter_worker, and of nothing else.
--
-- How the worker uses it (Gate 3, through the Supabase session pooler):
--   1. connect as lh_worker_login (session_user = lh_worker_login);
--   2. run: set role lead_hunter_worker;  (current_user = lead_hunter_worker, so file 04 grants and RLS apply).
-- lh_is_do_not_contact() checks pg_has_role(session_user, 'lead_hunter_worker', 'member'), and session_user stays
-- lh_worker_login after SET ROLE, so the check passes for this login and for nothing else.
-- Without SET ROLE the login has no table or function privilege at all.

begin;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'lh_worker_login') then
    create role lh_worker_login login nosuperuser nobypassrls nocreatedb nocreaterole noinherit noreplication;
  end if;
end $$;

-- Enforce the attributes on every run, in case the role already existed with other ones.
alter role lh_worker_login login nosuperuser nobypassrls nocreatedb nocreaterole noinherit noreplication;

grant lead_hunter_worker to lh_worker_login;

commit;
