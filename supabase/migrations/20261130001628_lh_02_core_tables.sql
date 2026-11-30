-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter Phase 1, file 2 of 4.
-- Cold-prospect tables, separate from public.leads. New tables only; nothing existing is altered.
--
--   * anon, public and service_role get NO privilege on any of these tables (service_role bypasses RLS but
--     not grants, and Supabase default privileges would otherwise give it everything).
--   * Only signed-in superadmin and admin read or write, through RLS + column-level grants. speaker and
--     accounts without a user_roles row see nothing.
--   * Nobody can delete. Prospects are retired with status 'archived'. Activities are append-only.
--   * phone_key, email_key, domain_key, duplicate_of are written only by the guard trigger from 03_do_not_contact.sql;
--     no role has a column grant on them.
--   * No column or status exists for sending, queueing or scheduling anything.

begin;

create table if not exists public.campaigns (
  id          bigint generated always as identity primary key,
  name        text not null,
  offer       text,
  target_notes text,
  status      text not null default 'draft' check (status in ('draft', 'active', 'paused', 'archived')),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.search_jobs (
  id            bigint generated always as identity primary key,
  campaign_id   bigint references public.campaigns(id),
  query         text not null,
  city          text,
  category      text,
  status        text not null default 'pending'
                check (status in ('pending', 'running', 'done', 'failed', 'cancelled')),
  result_count  integer not null default 0,
  error         text,
  requested_by  uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  started_at    timestamptz,
  finished_at   timestamptz
);

create table if not exists public.prospects (
  id               bigint generated always as identity primary key,
  source           text not null,
  source_ref       text,
  source_url       text,
  search_job_id    bigint references public.search_jobs(id),
  campaign_id      bigint references public.campaigns(id),
  business_name    text not null,
  category         text,
  city             text,
  area             text,
  address          text,
  phone            text,
  email            text,
  website          text,
  website_status   text not null default 'unknown'
                   check (website_status in ('unknown', 'no_website', 'broken', 'ok')),
  score            integer,
  score_reason     text,
  enrichment       jsonb not null default '{}'::jsonb,
  draft_en         text,
  draft_updated_at timestamptz,
  phone_key        text,
  email_key        text,
  domain_key       text,
  status           text not null default 'new'
                   check (status in ('new', 'reviewed', 'shortlisted', 'contacted', 'replied', 'won', 'lost',
                                     'previously_contacted', 'duplicate', 'do_not_contact', 'archived')),
  duplicate_of     bigint references public.prospects(id),
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index if not exists prospects_source_ref_uniq on public.prospects (source, source_ref) where source_ref is not null;
create index if not exists prospects_phone_key_idx  on public.prospects (phone_key);
create index if not exists prospects_email_key_idx  on public.prospects (email_key);
create index if not exists prospects_domain_key_idx on public.prospects (domain_key);
create index if not exists prospects_status_idx     on public.prospects (status);

create table if not exists public.prospect_activities (
  id          bigint generated always as identity primary key,
  prospect_id bigint not null references public.prospects(id) on delete restrict,
  kind        text not null
              check (kind in ('system', 'call', 'whatsapp', 'email_manual', 'note', 'status_change', 'legacy_contacted')),
  channel     text,
  outcome     text,
  note        text check (note is null or char_length(note) <= 500),
  created_by  uuid,
  created_at  timestamptz not null default now(),
  -- system and legacy rows have no author; every staff kind has one
  check ((kind in ('system', 'legacy_contacted')) = (created_by is null))
);

create index if not exists prospect_activities_prospect_idx on public.prospect_activities (prospect_id, created_at desc);

-- updated_at, and draft_updated_at whenever the draft text changes. Plain text only; nothing here sends anything.
create or replace function public.lh_prospects_touch()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.draft_en is not null then new.draft_updated_at := clock_timestamp(); end if;
  elsif new.draft_en is distinct from old.draft_en then
    new.draft_updated_at := case when new.draft_en is null then null else clock_timestamp() end;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists lh_prospects_touch on public.prospects;
create trigger lh_prospects_touch before insert or update on public.prospects
  for each row execute function public.lh_prospects_touch();

-- Explicit privileges: start from nothing, then grant only what is listed.
revoke execute on function public.lh_prospects_touch() from public, anon, authenticated, service_role;

revoke all on public.campaigns, public.search_jobs, public.prospects, public.prospect_activities
  from public, anon, authenticated, service_role;
revoke all on sequence public.campaigns_id_seq, public.search_jobs_id_seq, public.prospects_id_seq,
  public.prospect_activities_id_seq from public, anon, authenticated, service_role;

alter table public.campaigns enable row level security;
alter table public.search_jobs enable row level security;
alter table public.prospects enable row level security;
alter table public.prospect_activities enable row level security;

grant select on public.campaigns, public.search_jobs, public.prospects, public.prospect_activities to authenticated;
grant insert, update on public.campaigns, public.search_jobs to authenticated;
grant insert (source, source_ref, source_url, search_job_id, campaign_id, business_name, category, city, area,
              address, phone, email, website, website_status, score, score_reason, enrichment, draft_en, notes)
  on public.prospects to authenticated;
grant update (campaign_id, business_name, category, city, area, address, phone, email, website, source_url,
              website_status, score, score_reason, enrichment, draft_en, notes, status)
  on public.prospects to authenticated;
grant insert on public.prospect_activities to authenticated;

-- RLS: superadmin and admin only (same check as 20261123000002_lead_activities_v2.sql).
do $$
declare
  t text;
  staff constant text := 'exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in (''superadmin'', ''admin''))';
begin
  foreach t in array array['campaigns', 'search_jobs', 'prospects', 'prospect_activities'] loop
    execute format('drop policy if exists "lh staff read" on public.%I', t);
    execute format('create policy "lh staff read" on public.%I for select to authenticated using (%s)', t, staff);
  end loop;
  foreach t in array array['campaigns', 'search_jobs', 'prospects'] loop
    execute format('drop policy if exists "lh staff insert" on public.%I', t);
    execute format('create policy "lh staff insert" on public.%I for insert to authenticated with check (%s)', t, staff);
    execute format('drop policy if exists "lh staff update" on public.%I', t);
    execute format('create policy "lh staff update" on public.%I for update to authenticated using (%s) with check (%s)', t, staff, staff);
  end loop;
  drop policy if exists "lh staff insert" on public.prospect_activities;
  execute format(
    'create policy "lh staff insert" on public.prospect_activities for insert to authenticated with check (%s and created_by = auth.uid() and kind in (''call'', ''whatsapp'', ''email_manual'', ''note'', ''status_change''))',
    staff);
end $$;

commit;
