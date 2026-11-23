-- Read-only integration path for the Notion Worker. NOT applied anywhere yet.
--
-- What it adds:
--   integration_keys        dedicated, revocable, rotatable credentials (only SHA-256 hashes are stored)
--   integration_leads(...)  the ONE read path: returns only id, name, status, follow_up_at, follow_up_time
--
-- Why a function instead of a database role or the service key:
--   * EXECUTE is granted to service_role ONLY (server-side, in the Next.js route). anon/authenticated cannot call it,
--     so the public anon key cannot bypass the route.
--   * The function checks the credential itself, enforces a per-key limit (60 calls/minute, in the database, so a
--     direct call cannot bypass it), then runs a fixed SELECT of five columns. No write path to leads at all.
--   * Revoking or rotating a key is a one-row update; no redeploy.
--
-- Only integration_keys.last_used_at is ever written (at most once a minute per key).
-- ROLLBACK: drop function public.integration_leads(text, text, date, date, int, text); drop table public.integration_rate; drop table public.integration_keys;

begin;

create table if not exists public.integration_keys (
  id           text primary key check (id ~ '^[0-9a-f]{8}$'),
  label        text not null,
  key_hash     text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  scopes       text[] not null default array['leads:read'],
  created_at   timestamptz not null default now(),
  expires_at   timestamptz,
  revoked_at   timestamptz,
  last_used_at timestamptz
);
alter table public.integration_keys enable row level security;   -- no policies: unreadable by anon/authenticated
revoke all on public.integration_keys from anon, authenticated;

create table if not exists public.integration_rate (
  key_id text        not null,
  minute timestamptz not null,
  hits   int         not null default 0,
  primary key (key_id, minute)
);
alter table public.integration_rate enable row level security;
revoke all on public.integration_rate from anon, authenticated;

create or replace function public.integration_leads(
  p_key_id text,
  p_secret text,
  p_from   date,
  p_to     date,
  p_limit  int  default 50,
  p_status text default null
)
returns table (id bigint, name text, status text, follow_up_at date, follow_up_time text)
language plpgsql
security definer
set search_path = public
as $$
declare
  k       public.integration_keys%rowtype;
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 500);
  v_hits  int;
begin
  select * into k from public.integration_keys where integration_keys.id = p_key_id;

  -- One generic failure for unknown id, wrong secret, revoked and expired keys (no oracle).
  if not found
     or k.revoked_at is not null
     or (k.expires_at is not null and k.expires_at <= now())
     or k.key_hash <> encode(sha256(convert_to(coalesce(p_secret, ''), 'utf8')), 'hex') then
    raise exception 'unauthorized' using errcode = 'PT401';
  end if;

  if not ('leads:read' = any (k.scopes)) then
    raise exception 'forbidden' using errcode = 'PT403';
  end if;

  -- Per-key limit inside the database: 60 calls per minute, whatever path calls us.
  insert into public.integration_rate as r (key_id, minute, hits)
  values (k.id, date_trunc('minute', now()), 1)
  on conflict (key_id, minute) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  if v_hits > 60 then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  if random() < 0.01 then
    delete from public.integration_rate where minute < now() - interval '1 day';
  end if;

  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 366
     or (p_status is not null and p_status !~ '^[a-z_]{1,30}$') then
    raise exception 'bad_request' using errcode = 'PT400';
  end if;

  update public.integration_keys
     set last_used_at = now()
   where integration_keys.id = k.id
     and (last_used_at is null or last_used_at < now() - interval '1 minute');

  return query
    select l.id, l.name, l.status, l.follow_up_at, l.follow_up_time
    from public.leads l
    where l.follow_up_at between p_from and p_to
      and (p_status is null or l.status = p_status)
    order by l.follow_up_at, l.follow_up_time nulls last, l.id
    limit v_limit;
end;
$$;

revoke execute on function public.integration_leads(text, text, date, date, int, text) from public, anon, authenticated;
grant execute on function public.integration_leads(text, text, date, date, int, text) to service_role;

commit;
