-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter search trigger, file 10. Applied to production as lh_search_budget_read_and_inputs (verified).
-- Needs owner approval before it runs on lead-hunter-test, and a second approval before production.
-- Reverse: 10_search_budget_read_and_inputs_rollback.sql.
--
-- What it does:
--   1. Staff (superadmin/admin) may READ the monthly SerpAPI usage row, so the admin budget bar works.
--      Before: lh_search_usage was worker-only, so the admin page could not show usage.
--   2. Staff may set max_results and force_refresh on their own pending request. The check constraint
--      from file 09 (max_results 1..50) still applies. Before: only query, city, category, campaign_id.
--
-- What it does NOT do: it does not change the worker, the kill switch, the SerpAPI key, or the
-- monthly limit. The limit (230) stays in the worker's environment variables.

begin;

-- 1. Staff read of the monthly usage row. Read-only; RLS stays on.
grant select on public.lh_search_usage to authenticated;

drop policy if exists "lh staff read usage" on public.lh_search_usage;
create policy "lh staff read usage" on public.lh_search_usage
  for select to authenticated
  using (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')
    )
  );

-- 2. Extra column INSERT grants for the two request fields. The status and requested_by rules in
--    "lh staff insert" are unchanged, so staff still cannot create anything but a pending request.
grant insert (max_results, force_refresh) on public.search_jobs to authenticated;

commit;
