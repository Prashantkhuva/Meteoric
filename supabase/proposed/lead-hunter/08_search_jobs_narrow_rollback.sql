  -- PROPOSED ROLLBACK for 08_search_jobs_narrow.sql. Restores the exact state from before file 8.
  -- Reason for each step is the reverse of the matching step in file 8.

  begin;

  -- 1. Column-level INSERT added by file 8 goes away first.
  revoke insert (query, city, category, campaign_id) on public.search_jobs from authenticated;

  -- 2. Restore the table-wide INSERT and UPDATE grants exactly as in 02_core_tables.sql.
  grant insert, update on public.search_jobs to authenticated;

  -- 3. Restore the original staff insert policy (02_core_tables.sql, staff check only).
  drop policy if exists "lh staff insert" on public.search_jobs;
  create policy "lh staff insert" on public.search_jobs
    for insert to authenticated
    with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')));

  -- 4. Restore the original staff update policy (02_core_tables.sql, staff check on USING and WITH CHECK).
  drop policy if exists "lh staff update" on public.search_jobs;
  create policy "lh staff update" on public.search_jobs
    for update to authenticated
    using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')))
    with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')));

  -- 5. Worker policies were never changed by file 8; nothing to restore there.

  commit;
