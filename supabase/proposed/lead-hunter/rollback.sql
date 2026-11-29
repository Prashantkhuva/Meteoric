-- PROPOSED. Undo of Lead Hunter Phase 1 files 01-04 (and the seed): drops the five new tables, the lh_* functions
-- and the lead_hunter_worker role. It REFUSES to run while do_not_contact has any row: that list is permanent, and
-- dropping it would forget refusals. It does not touch any pre-existing table or function.
-- The worker role is removed with explicit revokes (no DROP OWNED BY), so a non-superuser owner can run this.
-- The share-link hardening has its own undo: 05_rollback_harden_public_function_execute.sql.
-- Safe to run twice (the second run finds nothing to drop).

begin;

do $$
declare n bigint;
begin
  if to_regclass('public.do_not_contact') is not null then
    execute 'select count(*) from public.do_not_contact' into n;
    if n > 0 then
      raise exception 'do_not_contact has rows; refusing to drop';
    end if;
  end if;
end $$;

drop table if exists public.prospect_activities;
drop table if exists public.prospects;
drop table if exists public.search_jobs;
drop table if exists public.campaigns;
drop table if exists public.do_not_contact;

drop function if exists public.lh_mark_do_not_contact(bigint);
drop function if exists public.lh_is_do_not_contact(text, text, text);
drop function if exists public.lh_prospects_guard();
drop function if exists public.lh_prospects_flag_matches();
drop function if exists public.lh_prospects_follow_original();
drop function if exists public.lh_assert_one_phone(text);
drop function if exists public.lh_prospects_touch();
drop function if exists public.lh_dnc_propagate();
drop function if exists public.lh_dnc_immutable();
drop function if exists public.lh_dnc_no_truncate();
drop function if exists public.lh_keys_listed(text, text, text);
drop function if exists public.lh_email_key(text);
drop function if exists public.lh_business_domain(text);
drop function if exists public.lh_normalize_email(text);
drop function if exists public.lh_normalize_phone(text);
drop function if exists public.lh_trim(text);

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'lead_hunter_worker') then
    -- Explicit revokes, not DROP OWNED BY: on PostgreSQL 16+ a non-superuser owner (Supabase's postgres role)
    -- gets "permission denied to drop objects" from DROP OWNED. The tables and functions are already gone;
    -- what is left are the worker's grants on the schema and on whatever else exists in it.
    revoke all on all tables in schema public from lead_hunter_worker;
    revoke all on all sequences in schema public from lead_hunter_worker;
    revoke all on all functions in schema public from lead_hunter_worker;
    revoke all on schema public from lead_hunter_worker;
    drop role lead_hunter_worker;
  end if;
end $$;

commit;
