-- PROPOSED ROLLBACK for 01_role_based_policies.sql. Restores the exact policies from
-- supabase/applied-history/20261122000004_restore_authenticated_policies.sql (any signed-in user, full CRUD).
-- Reason for each step is the reverse of the matching step in file 1.

begin;

-- 2. Role-based policies go; the original "Authenticated users can ..." policies come back unchanged.
do $$
declare
  t text;
begin
  foreach t in array array['clients', 'proposals', 'invoices', 'projects', 'bank_accounts']
  loop
    execute format('drop policy if exists %I on public.%I', 'Staff with view can read ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Staff with write can insert ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Staff with write can update ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Staff with write can delete ' || t, t);

    execute format('drop policy if exists %I on public.%I', 'Authenticated users can view ' || t, t);
    execute format('create policy %I on public.%I for select to authenticated using (auth.role() = ''authenticated'')', 'Authenticated users can view ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can insert ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (auth.role() = ''authenticated'')', 'Authenticated users can insert ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can update ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using (auth.role() = ''authenticated'')', 'Authenticated users can update ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can delete ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using (auth.role() = ''authenticated'')', 'Authenticated users can delete ' || t, t);
  end loop;
end $$;

-- 1. The permission function is only used by the policies dropped above.
drop function if exists public.app_has_permission(text);

commit;
