-- PROPOSED (not in supabase/migrations on purpose). Role-based RLS for admin tables, file 1.
-- Reverse: 01_role_based_policies_rollback.sql. Apply to the test project first; production only with approval.
--
-- Before: clients, proposals, invoices, projects and bank_accounts had "Authenticated users can ..." policies
-- with using/with check (auth.role() = 'authenticated'). Any signed-in account, including one with no
-- user_roles row, could read and change every row through PostgREST, bypassing the server-action guards.
-- After: the database applies the same permission flags as assertCan() in src/lib/admin-permissions.ts:
--   read (select)                 -> "view"
--   insert / update / delete      -> "write"
-- A signed-in user without a known role gets nothing. anon has no policy on these tables (unchanged).
-- service_role bypasses RLS, so the routes that use it (share links, Razorpay webhook, public forms) are unaffected.

begin;

-- 1. One permission check, mirroring the role rules of resolvePermissions() in src/lib/admin-permissions.ts:
--    - user_roles.role = 'superadmin' -> every permission
--      (The app also trusts a hardcoded superadmin email. The database does not: user_roles is the only source.)
--    - role 'admin'   -> view unless can_view_all_data = false; write = true
--    - role 'speaker' -> view unless can_view_all_data = false; write = false
--    - no row, or any other role -> nothing
--    security definer: reads user_roles without depending on its own RLS. Empty search_path: no hijacking.
create or replace function public.app_has_permission(perm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    else coalesce((
      select case
        when ur.role = 'superadmin' then true
        when ur.role is null or ur.role not in ('admin', 'speaker') then false
        when perm = 'view' then ur.can_view_all_data is distinct from false
        when perm = 'write' then ur.role = 'admin'
        else false
      end
      from public.user_roles ur
      where ur.user_id = auth.uid()
    ), false)
  end
$$;

-- Reason: only signed-in requests evaluate these policies; anon and public never need to call it.
revoke execute on function public.app_has_permission(text) from public, anon;
grant execute on function public.app_has_permission(text) to authenticated;

-- 2. Replace the four "Authenticated users can ..." policies on each table with role-based ones.
--    (select ...) wrapper: evaluated once per statement, not once per row.
do $$
declare
  t text;
begin
  foreach t in array array['clients', 'proposals', 'invoices', 'projects', 'bank_accounts']
  loop
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can view ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can insert ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can update ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can delete ' || t, t);

    execute format('create policy %I on public.%I for select to authenticated using ((select public.app_has_permission(''view'')))', 'Staff with view can read ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.app_has_permission(''write'')))', 'Staff with write can insert ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.app_has_permission(''write''))) with check ((select public.app_has_permission(''write'')))', 'Staff with write can update ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.app_has_permission(''write'')))', 'Staff with write can delete ' || t, t);
  end loop;
end $$;

commit;
