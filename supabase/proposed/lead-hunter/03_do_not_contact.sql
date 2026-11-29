-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter Phase 1, file 3 of 4.
-- Permanent Do-Not-Contact list on phone, email and website domain, plus the guard trigger on public.prospects.
--
--   * No role can insert, update, delete or truncate public.do_not_contact directly. Keys enter the list only
--     through lh_mark_do_not_contact(), which a signed-in superadmin/admin calls on one prospect.
--   * Triggers also refuse update, delete and truncate for every role, including the table owner.
--   * service_role has no access to the table at all.
--   * A prospect whose phone, email or website domain is on the list is forced to status 'do_not_contact',
--     but ITS OWN keys are not copied onto the list (a shared agency email would otherwise chain).
--   * BEFORE triggers cannot see generated columns, so phone_key/email_key/domain_key are plain columns that
--     lh_prospects_guard fills from NEW.phone / NEW.email / NEW.website.
--   * Guard and propagation triggers read the list as the table owner (security definer), because the worker
--     role has no privilege on the table. Never use "force row level security" on these tables.

begin;

create table if not exists public.do_not_contact (
  id                 bigint generated always as identity primary key,
  value_type         text not null check (value_type in ('phone', 'email', 'domain')),
  value              text not null,
  reason             text not null default 'DO_NOT_CONTACT',
  -- plain column, deliberately no foreign key: no cascade or set-null may ever touch a list row
  source_prospect_id bigint,
  created_by         uuid default auth.uid(),
  created_at         timestamptz not null default now(),
  unique (value_type, value),
  check (value_type <> 'phone' or value ~ '^[0-9]{10}$'),
  check (value_type <> 'email' or (public.lh_normalize_email(value) = value and position('@' in value) > 0)),
  check (value_type <> 'domain' or (public.lh_business_domain(value) = value) is true)
);

-- Email key: Lead Hunter's strip().lower(), but only values that contain an "@" (so "N/A" never blocks anyone).
create or replace function public.lh_email_key(p text)
returns text language sql immutable set search_path = public as $$
  select case when position('@' in e) > 0 then e end from (select public.lh_normalize_email(p) as e) s
$$;

create or replace function public.lh_keys_listed(pk text, ek text, dk text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.do_not_contact d
     where (d.value_type = 'phone' and d.value = pk)
        or (d.value_type = 'email' and d.value = ek)
        or (d.value_type = 'domain' and d.value = dk))
$$;

-- Permanence: nobody may change or remove a list row, whatever their privileges.
create or replace function public.lh_dnc_immutable()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  raise exception 'do_not_contact is permanent' using errcode = '42501';
end $$;

drop trigger if exists lh_dnc_immutable on public.do_not_contact;
create trigger lh_dnc_immutable before update or delete on public.do_not_contact
  for each row execute function public.lh_dnc_immutable();

create or replace function public.lh_dnc_no_truncate()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  raise exception 'do_not_contact is permanent' using errcode = '42501';
end $$;

drop trigger if exists lh_dnc_no_truncate on public.do_not_contact;
create trigger lh_dnc_no_truncate before truncate on public.do_not_contact
  for each statement execute function public.lh_dnc_no_truncate();

-- A new list entry blocks every existing prospect that matches it. Their own keys are NOT added.
create or replace function public.lh_dnc_propagate()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.prospects set status = 'do_not_contact'
   where status <> 'do_not_contact'
     and ((new.value_type = 'phone' and phone_key = new.value)
       or (new.value_type = 'email' and email_key = new.value)
       or (new.value_type = 'domain' and domain_key = new.value));
  return null;
end $$;

drop trigger if exists lh_dnc_propagate on public.do_not_contact;
create trigger lh_dnc_propagate after insert on public.do_not_contact
  for each row execute function public.lh_dnc_propagate();

-- The phone field holds ONE number. Several numbers in one field ("98765 43210 / 98765 43211") would hide all but
-- the last ten digits from every match, so they are refused with a clear error instead.
create or replace function public.lh_assert_one_phone(p text)
returns void language plpgsql immutable set search_path = public as $$
begin
  if p is not null and (p ~ '[/,;]' or length(regexp_replace(p, '\D', '', 'g')) > 13) then
    raise exception 'phone must be one number: no "/", "," or ";" and at most 13 digits' using errcode = '22023';
  end if;
end $$;

-- The guard: keys, Do-Not-Contact block, duplicate detection. Runs on insert and whenever phone, email,
-- website or status is written.
create or replace function public.lh_prospects_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  worked constant text[] := array['contacted', 'replied', 'won', 'lost', 'previously_contacted', 'do_not_contact'];
  pk text;
  ek text;
  dk text;
  listed boolean;
  requested_dup boolean;
  keys_changed boolean;
  to_new boolean;
  full_scope boolean;
  m record;
begin
  -- 0. One phone number per field (checked when the phone is written).
  if tg_op = 'INSERT' or new.phone is distinct from old.phone then
    perform public.lh_assert_one_phone(new.phone);
  end if;
  pk := public.lh_normalize_phone(new.phone);
  ek := public.lh_email_key(new.email);
  dk := public.lh_business_domain(new.website);

  -- 1. A refused prospect is frozen: no status change, no change of contact details.
  if tg_op = 'UPDATE' and old.status = 'do_not_contact' then
    if new.status is distinct from old.status then
      raise exception 'status of a refused prospect cannot change' using errcode = '42501';
    end if;
    if new.phone is distinct from old.phone or new.email is distinct from old.email
       or new.website is distinct from old.website then
      raise exception 'contact details of a refused prospect are frozen' using errcode = '42501';
    end if;
  end if;

  listed := public.lh_keys_listed(pk, ek, dk);
  new.phone_key := pk;
  new.email_key := ek;
  new.domain_key := dk;

  -- 2. do_not_contact is reachable only through the list (lh_mark_do_not_contact writes the keys first).
  if new.status = 'do_not_contact' and not listed then
    raise exception 'use lh_mark_do_not_contact to refuse a prospect' using errcode = '42501';
  end if;

  -- 3. A list match blocks the row. Its own keys are not copied.
  if listed then
    new.status := 'do_not_contact';
    new.duplicate_of := null;
    return new;
  end if;

  -- 4. A duplicate never turns back into 'new' by itself. While it stays a duplicate, editing or emptying its
  --    phone, email or website changes nothing about its status or duplicate_of; only a status change by an admin
  --    moves it out, and then duplicate_of is cleared.
  if tg_op = 'UPDATE' and old.status = 'duplicate' then
    if new.status = 'duplicate' then
      return new;
    end if;
    new.duplicate_of := null;
  end if;

  -- 5. Duplicate check: on insert, when a key changes, when 'duplicate' is requested, and when a row is moved
  --    into 'new' (then only against rows that were already worked).
  requested_dup := new.status = 'duplicate' and (tg_op = 'INSERT' or old.status <> 'duplicate');
  keys_changed := tg_op = 'INSERT'
    or pk is distinct from old.phone_key or ek is distinct from old.email_key or dk is distinct from old.domain_key;
  to_new := tg_op = 'UPDATE' and new.status = 'new' and old.status <> 'new';
  if not (keys_changed or requested_dup or to_new) then return new; end if;
  full_scope := keys_changed or requested_dup;

  -- Matches: any row that was already worked (contacted, replied, won, lost, previously_contacted) or refused
  -- (status do_not_contact, including rows that only matched the list), older or newer,
  -- and in the full check also any older row of any status. Worked rows win; rows that are themselves duplicates
  -- count, and the new duplicate points at THEIR original.
  select p.id, p.duplicate_of into m
    from public.prospects p
   where p.id <> new.id
     and p.duplicate_of is distinct from new.id  -- rows whose original is this row never count: no row is its own original
     and ((pk is not null and p.phone_key = pk)
       or (ek is not null and p.email_key = ek)
       or (dk is not null and p.domain_key = dk))
     and (p.status = any (worked) or (full_scope and p.id < new.id))
   order by (p.status = any (worked)) desc, p.id
   limit 1;

  if found then
    if new.status in ('new', 'duplicate') then
      new.status := 'duplicate';
      new.duplicate_of := coalesce(m.duplicate_of, m.id);
    end if;
  elsif requested_dup then
    raise exception 'not a duplicate: no other prospect shares this phone, email or website' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists lh_prospects_guard on public.prospects;
create trigger lh_prospects_guard before insert or update of phone, email, website, status on public.prospects
  for each row execute function public.lh_prospects_guard();

-- When a row is inserted as, or becomes, a worked or refused row (contacted, replied, won, lost, previously_contacted,
-- do_not_contact), every
-- 'new' row that matches it turns into a duplicate of it, whether that row was created before or after. The guard
-- trigger fills duplicate_of when each of those rows is updated.
create or replace function public.lh_prospects_flag_matches()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = any (array['contacted', 'replied', 'won', 'lost', 'previously_contacted', 'do_not_contact'])
     and (tg_op = 'INSERT' or old.status is distinct from new.status
          or new.phone_key is distinct from old.phone_key or new.email_key is distinct from old.email_key
          or new.domain_key is distinct from old.domain_key) then
    update public.prospects set status = 'duplicate'
     where status = 'new' and id <> new.id
       and ((new.phone_key is not null and phone_key = new.phone_key)
         or (new.email_key is not null and email_key = new.email_key)
         or (new.domain_key is not null and domain_key = new.domain_key));
  end if;
  return null;
end $$;

drop trigger if exists lh_prospects_flag_matches on public.prospects;
create trigger lh_prospects_flag_matches after insert or update of phone, email, website, status on public.prospects
  for each row execute function public.lh_prospects_flag_matches();

-- duplicate_of always points at the real original. When a row that other rows point at becomes a duplicate itself,
-- those rows move to ITS original (the guard never picks a row whose original is the row being flagged, so no cycle).
create or replace function public.lh_prospects_follow_original()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'duplicate' and old.status is distinct from 'duplicate' and new.duplicate_of is not null then
    update public.prospects set duplicate_of = new.duplicate_of
     where duplicate_of = new.id and id <> new.id and id <> new.duplicate_of;
  end if;
  return null;
end $$;

drop trigger if exists lh_prospects_follow_original on public.prospects;
-- Not "update of status": the guard can change the status inside an update that only names email or phone,
-- and a column-list trigger looks at the statement's own column list.
create trigger lh_prospects_follow_original after update on public.prospects
  for each row execute function public.lh_prospects_follow_original();

-- The only way keys enter the list. Callable by a signed-in superadmin/admin only (the check is in the body).
create or replace function public.lh_mark_do_not_contact(p_prospect_id bigint)
returns json language plpgsql security definer set search_path = public as $$
declare
  r public.prospects%rowtype;
  n integer;
begin
  if not exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into r from public.prospects where id = p_prospect_id for update;
  if not found then
    raise exception 'prospect not found' using errcode = 'P0002';
  end if;
  if r.phone_key is null and r.email_key is null and r.domain_key is null then
    raise exception 'prospect has no phone, email or website domain; archive it instead' using errcode = '22023';
  end if;
  -- keys first: the block must hold even if the status update below fails (same transaction either way)
  insert into public.do_not_contact (value_type, value, source_prospect_id, created_by)
  select v.t, v.k, r.id, auth.uid()
    from (values ('phone', r.phone_key), ('email', r.email_key), ('domain', r.domain_key)) as v(t, k)
   where v.k is not null
  on conflict (value_type, value) do nothing;
  get diagnostics n = row_count;
  update public.prospects set status = 'do_not_contact' where id = r.id;
  return json_build_object('keys_added', n);
end $$;

-- Check a phone / email / website against the list. Superadmin/admin and the Phase 2 worker only.
create or replace function public.lh_is_do_not_contact(p_phone text, p_email text, p_website text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not (
    exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin'))
    or (exists (select 1 from pg_roles where rolname = 'lead_hunter_worker')
        and pg_has_role(session_user, 'lead_hunter_worker', 'member'))
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform public.lh_assert_one_phone(p_phone);
  return public.lh_keys_listed(
    public.lh_normalize_phone(p_phone), public.lh_email_key(p_email), public.lh_business_domain(p_website));
end $$;

-- Explicit privileges. Start from nothing.
revoke all on public.do_not_contact from public, anon, authenticated, service_role;
revoke all on sequence public.do_not_contact_id_seq from public, anon, authenticated, service_role;
alter table public.do_not_contact enable row level security;
grant select on public.do_not_contact to authenticated;
drop policy if exists "lh staff read" on public.do_not_contact;
create policy "lh staff read" on public.do_not_contact for select to authenticated
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')));

revoke execute on function
  public.lh_email_key(text), public.lh_keys_listed(text, text, text), public.lh_dnc_immutable(),
  public.lh_dnc_no_truncate(), public.lh_dnc_propagate(), public.lh_prospects_guard(),
  public.lh_assert_one_phone(text), public.lh_prospects_flag_matches(), public.lh_prospects_follow_original(),
  public.lh_mark_do_not_contact(bigint), public.lh_is_do_not_contact(text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.lh_mark_do_not_contact(bigint), public.lh_is_do_not_contact(text, text, text)
  to authenticated;

commit;
