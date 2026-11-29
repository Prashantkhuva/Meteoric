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

-- The guard: keys, Do-Not-Contact block, duplicate detection. Runs on insert and whenever phone, email,
-- website or status is written.
create or replace function public.lh_prospects_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pk text := public.lh_normalize_phone(new.phone);
  ek text := public.lh_email_key(new.email);
  dk text := public.lh_business_domain(new.website);
  listed boolean;
  requested_dup boolean;
  check_needed boolean;
  m record;
begin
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

  -- 4. Leaving 'duplicate' for any other status clears duplicate_of.
  if tg_op = 'UPDATE' and old.status = 'duplicate' and new.status <> 'duplicate' then
    new.duplicate_of := null;
  end if;

  -- 5. Duplicate check: on insert, when a key changes, or when 'duplicate' is requested.
  requested_dup := new.status = 'duplicate' and (tg_op = 'INSERT' or old.status <> 'duplicate');
  check_needed := tg_op = 'INSERT' or requested_dup
    or pk is distinct from old.phone_key or ek is distinct from old.email_key or dk is distinct from old.domain_key;
  if not check_needed then return new; end if;

  -- Older rows of ANY status match, including rows that are themselves duplicates; point at the original.
  select p.id, p.duplicate_of into m
    from public.prospects p
   where p.id < new.id
     and ((pk is not null and p.phone_key = pk)
       or (ek is not null and p.email_key = ek)
       or (dk is not null and p.domain_key = dk))
   order by p.id
   limit 1;

  if found then
    if new.status in ('new', 'duplicate') then
      new.status := 'duplicate';
      new.duplicate_of := coalesce(m.duplicate_of, m.id);
    end if;
  else
    if requested_dup then
      raise exception 'not a duplicate: no older prospect shares this phone, email or website' using errcode = '22023';
    end if;
    if tg_op = 'UPDATE' and new.status = 'duplicate' then
      new.status := 'new';
      new.duplicate_of := null;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists lh_prospects_guard on public.prospects;
create trigger lh_prospects_guard before insert or update of phone, email, website, status on public.prospects
  for each row execute function public.lh_prospects_guard();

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
  public.lh_mark_do_not_contact(bigint), public.lh_is_do_not_contact(text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.lh_mark_do_not_contact(bigint), public.lh_is_do_not_contact(text, text, text)
  to authenticated;

commit;
