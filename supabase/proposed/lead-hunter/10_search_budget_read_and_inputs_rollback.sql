-- ROLLBACK for 10_search_budget_read_and_inputs.sql. DRAFT, NOT APPLIED.
-- Restores the file 08/09 state: no staff read of lh_search_usage, no staff insert on max_results or force_refresh.

begin;

drop policy if exists "lh staff read usage" on public.lh_search_usage;
revoke select on public.lh_search_usage from authenticated;

revoke insert (max_results, force_refresh) on public.search_jobs from authenticated;

commit;
