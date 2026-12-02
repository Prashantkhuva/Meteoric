-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter search trigger, file 8. DRAFT.
-- Narrows who may write public.search_jobs. Reverse: 08_search_jobs_narrow_rollback.sql.
--
-- Before: authenticated had table-wide INSERT and UPDATE, so a staff user could set status, result_count,
-- error, started_at, finished_at and requested_by on any row. Only the worker should set those.
-- After: staff can only request a search (query, city, category, campaign_id). Only the worker moves a job
-- from pending to running to done or failed.

begin;

-- 1. Drop the table-wide write grants from authenticated.
--    Reason: they let a staff user write every column, including status and the result columns.
revoke insert, update on public.search_jobs from authenticated;

-- 2. Column-level INSERT for the request fields only.
--    Reason: a staff user asks for a search; the database sets requested_by (column default auth.uid()),
--    status (default 'pending'), and the result columns stay NULL or 0.
grant insert (query, city, category, campaign_id) on public.search_jobs to authenticated;

-- 3. Staff insert policy, tightened.
--    Reason: a staff row must be a pending request made by the caller, not a row for someone else.
--    requested_by is not a granted column, so it always comes from the default (auth.uid()); the check
--    below is a second line of defence in case the grant changes later.
drop policy if exists "lh staff insert" on public.search_jobs;
create policy "lh staff insert" on public.search_jobs
  for insert to authenticated
  with check (
    requested_by = auth.uid()
    and status = 'pending'
    and exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')
    )
  );

-- 4. Drop the staff update policy.
--    Reason: no staff path updates a search job any more. The worker is the only writer after insert.
drop policy if exists "lh staff update" on public.search_jobs;

-- 5. Worker policies are NOT changed here. Confirmed unchanged on lead-hunter-test before and after:
--    lh worker insert (pending, requested_by null), lh worker read (true),
--    lh worker update (using pending/running, check pending/running/done/failed/cancelled).
--    Worker column grants (04): insert (campaign_id, query, city, category);
--    update (status, result_count, error, started_at, finished_at).

commit;
