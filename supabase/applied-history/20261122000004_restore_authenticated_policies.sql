-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- REPAIR for 20261122000002. That migration dropped signed-in policies too: policies created without "TO"
-- are stored as "public", so they looked like anonymous policies. This restores them, scoped to "authenticated",
-- with the same expressions as the original migrations. Admin panel and mobile app need these.
-- Apply after 20261122000002 and 20261122000003. Anonymous access stays removed.

begin;

-- leads
drop policy if exists "Authenticated users can view leads" on public.leads;
create policy "Authenticated users can view leads" on public.leads for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update leads" on public.leads;
create policy "Authenticated users can update leads" on public.leads for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete leads" on public.leads;
create policy "Authenticated users can delete leads" on public.leads for delete to authenticated using (auth.role() = 'authenticated');

-- clients
drop policy if exists "Authenticated users can view clients" on public.clients;
create policy "Authenticated users can view clients" on public.clients for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can insert clients" on public.clients;
create policy "Authenticated users can insert clients" on public.clients for insert to authenticated with check (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update clients" on public.clients;
create policy "Authenticated users can update clients" on public.clients for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete clients" on public.clients;
create policy "Authenticated users can delete clients" on public.clients for delete to authenticated using (auth.role() = 'authenticated');

-- proposals, invoices, projects, bank_accounts (same four operations each)
do $$
declare
  t text;
begin
  foreach t in array array['proposals','invoices','projects','bank_accounts']
  loop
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

-- reviews (signed-in staff see and moderate all reviews; anonymous visitors see approved only, set elsewhere)
drop policy if exists "Authenticated users can view all reviews" on public.reviews;
create policy "Authenticated users can view all reviews" on public.reviews for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update reviews" on public.reviews;
create policy "Authenticated users can update reviews" on public.reviews for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete reviews" on public.reviews;
create policy "Authenticated users can delete reviews" on public.reviews for delete to authenticated using (auth.role() = 'authenticated');

-- sent_emails
drop policy if exists "Authenticated can manage sent_emails" on public.sent_emails;
create policy "Authenticated can manage sent_emails" on public.sent_emails for all to authenticated using (auth.role() = 'authenticated');

commit;
