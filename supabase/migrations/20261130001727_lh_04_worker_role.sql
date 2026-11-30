-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter Phase 1, file 4 of 4.
-- Least-privilege database role for the Phase 2 Python worker. It is NOT service_role and does NOT bypass RLS.
-- The role is created without login and without a password. The owner enables login and sets the password
-- later, by hand, outside git.
--
-- What the worker may do (and nothing else):
--   * insert prospects: always as status 'new' (it has no column grant on status or duplicate_of; the guard
--     trigger may turn a row into 'duplicate' or 'do_not_contact', which is why its RLS check allows those);
--   * enrich rows that are still new/duplicate (score, website status, English draft text, address, ...);
--   * create and finish search jobs; read campaigns;
--   * write 'system' activities only;
--   * ask lh_is_do_not_contact(). It has no privilege on do_not_contact itself.
-- Every other table in public, auth and storage is off limits. This file lists the whole grant set so it can be
-- audited at a glance.

begin;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'lead_hunter_worker') then
    create role lead_hunter_worker nologin nosuperuser nobypassrls nocreatedb nocreaterole noinherit;
  end if;
end $$;

grant usage on schema public to lead_hunter_worker;

revoke all on public.campaigns, public.search_jobs, public.prospects, public.prospect_activities,
  public.do_not_contact from lead_hunter_worker;
revoke all on sequence public.campaigns_id_seq, public.search_jobs_id_seq, public.prospects_id_seq,
  public.prospect_activities_id_seq, public.do_not_contact_id_seq from lead_hunter_worker;

grant select on public.campaigns, public.search_jobs, public.prospects, public.prospect_activities
  to lead_hunter_worker;

grant insert (source, source_ref, source_url, search_job_id, campaign_id, business_name, category, city, area,
              address, phone, email, website, website_status, score, score_reason, enrichment, draft_en)
  on public.prospects to lead_hunter_worker;
grant update (category, city, area, address, phone, email, website, source_url, website_status, score,
              score_reason, enrichment, draft_en)
  on public.prospects to lead_hunter_worker;

grant insert (campaign_id, query, city, category) on public.search_jobs to lead_hunter_worker;
grant update (status, result_count, error, started_at, finished_at) on public.search_jobs to lead_hunter_worker;

grant insert (prospect_id, kind, channel, outcome, note) on public.prospect_activities to lead_hunter_worker;

revoke execute on function
  public.lh_trim(text), public.lh_normalize_phone(text), public.lh_normalize_email(text), public.lh_business_domain(text),
  public.lh_email_key(text), public.lh_keys_listed(text, text, text), public.lh_prospects_touch(),
  public.lh_prospects_guard(), public.lh_assert_one_phone(text), public.lh_prospects_flag_matches(), public.lh_prospects_follow_original(), public.lh_dnc_immutable(), public.lh_dnc_no_truncate(), public.lh_dnc_propagate(),
  public.lh_mark_do_not_contact(bigint)
  from lead_hunter_worker;
grant execute on function public.lh_is_do_not_contact(text, text, text) to lead_hunter_worker;

-- RLS policies for the worker (RLS stays enabled on all of these tables).
drop policy if exists "lh worker read" on public.prospects;
create policy "lh worker read" on public.prospects for select to lead_hunter_worker using (true);
drop policy if exists "lh worker insert" on public.prospects;
-- The check sees the row AFTER the guard trigger, so it must allow what the trigger can produce.
create policy "lh worker insert" on public.prospects for insert to lead_hunter_worker
  with check (status in ('new', 'duplicate', 'do_not_contact'));
drop policy if exists "lh worker update" on public.prospects;
create policy "lh worker update" on public.prospects for update to lead_hunter_worker
  using (status in ('new', 'duplicate'))
  with check (status in ('new', 'duplicate', 'do_not_contact'));

drop policy if exists "lh worker read" on public.search_jobs;
create policy "lh worker read" on public.search_jobs for select to lead_hunter_worker using (true);
drop policy if exists "lh worker insert" on public.search_jobs;
create policy "lh worker insert" on public.search_jobs for insert to lead_hunter_worker
  with check (status = 'pending' and requested_by is null);
drop policy if exists "lh worker update" on public.search_jobs;
create policy "lh worker update" on public.search_jobs for update to lead_hunter_worker
  using (status in ('pending', 'running'))
  with check (status in ('pending', 'running', 'done', 'failed', 'cancelled'));

drop policy if exists "lh worker read" on public.campaigns;
create policy "lh worker read" on public.campaigns for select to lead_hunter_worker using (true);

drop policy if exists "lh worker read" on public.prospect_activities;
create policy "lh worker read" on public.prospect_activities for select to lead_hunter_worker using (true);
drop policy if exists "lh worker insert" on public.prospect_activities;
create policy "lh worker insert" on public.prospect_activities for insert to lead_hunter_worker
  with check (kind = 'system' and created_by is null);

commit;
