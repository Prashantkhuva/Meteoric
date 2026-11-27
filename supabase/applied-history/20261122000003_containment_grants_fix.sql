-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- Follow-up to 20261122000002_containment_public_access.sql.
-- 1. Function EXECUTE is granted to PUBLIC by default, so revoking from anon alone does not work. Revoke from
--    public and anon, and grant back only to authenticated (mobile app, signed in) or service_role (server).
-- 2. Make the public form grants explicit instead of relying on the platform defaults:
--    anon may INSERT leads, clients and reviews (contact and review forms) and SELECT reviews (RLS limits this
--    to approved rows).

begin;

grant insert on public.leads, public.clients, public.reviews to anon;
grant select on public.reviews to anon;

revoke execute on function public.list_users_with_roles() from public, anon;
grant execute on function public.list_users_with_roles() to authenticated;

revoke execute on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_proc where proname = 'decision_accuracy') then
    execute 'revoke execute on function public.decision_accuracy() from public, anon, authenticated';
    execute 'grant execute on function public.decision_accuracy() to service_role';
  end if;
end $$;

commit;
