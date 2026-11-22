-- Atomic per-email limits for the public forms. NOT applied anywhere yet.
--
-- Leads:   at most 3 stored per email (or per phone when no email) per rolling hour.
-- Reviews: at most 1 stored per email per rolling day.
--
-- The check and the insert happen in ONE transaction while holding a per-key advisory lock, so any number
-- of parallel requests for the same key are serialised: exactly `p_max` get stored, the rest are told to retry
-- (with how many seconds are left). No counter table, nothing to clean up, nothing stored for refused calls.
--
-- Callable by the service role only (the Next.js server actions). Deploy order: this migration first or last,
-- the app works either way (it falls back to a degraded path if the functions are missing, see
-- docs/public-forms-failure-modes.md).
-- ROLLBACK: drop function public.submit_lead(jsonb, int, int); drop function public.submit_review(jsonb, int, int);

begin;

create index if not exists leads_email_lower_created_idx on public.leads (lower(email), created_at);
create index if not exists reviews_email_lower_created_idx on public.reviews (lower(email), created_at);

create or replace function public.submit_lead(p_lead jsonb, p_max int default 3, p_window_seconds int default 3600)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email  text := nullif(lower(btrim(coalesce(p_lead->>'email', ''))), '');
  v_phone  text := nullif(regexp_replace(coalesce(p_lead->>'phone', ''), '[^0-9+]', '', 'g'), '');
  v_key    text;
  v_count  int;
  v_oldest timestamptz;
  v_id     bigint;
begin
  -- Limit key: the email; phone-only enquiries are limited by phone.
  v_key := coalesce('e:' || v_email, 'p:' || v_phone);
  if v_key is null or nullif(btrim(coalesce(p_lead->>'name', '')), '') is null then
    return jsonb_build_object('status', 'invalid');
  end if;

  -- Serialises all concurrent submissions for this key until this transaction ends.
  perform pg_advisory_xact_lock(hashtextextended('submit_lead:' || v_key, 0));

  select count(*), min(created_at) into v_count, v_oldest
  from public.leads
  where created_at > now() - make_interval(secs => p_window_seconds)
    and (
      (v_email is not null and lower(email) = v_email)
      or (v_email is null and regexp_replace(coalesce(phone, ''), '[^0-9+]', '', 'g') = v_phone)
    );

  if v_count >= p_max then
    return jsonb_build_object(
      'status', 'limited',
      'retry_after_seconds',
      greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_window_seconds) - now())))::int)
    );
  end if;

  insert into public.leads (name, email, phone, company, services, details, budget, timeline, source, status)
  values (
    p_lead->>'name', v_email, nullif(p_lead->>'phone', ''), nullif(p_lead->>'company', ''),
    nullif(p_lead->>'services', ''), nullif(p_lead->>'details', ''), nullif(p_lead->>'budget', ''),
    nullif(p_lead->>'timeline', ''), 'website', 'inquiry'
  )
  returning id into v_id;

  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

create or replace function public.submit_review(p_review jsonb, p_max int default 1, p_window_seconds int default 86400)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email  text := nullif(lower(btrim(coalesce(p_review->>'email', ''))), '');
  v_count  int;
  v_oldest timestamptz;
  v_id     bigint;
begin
  if v_email is null
     or nullif(btrim(coalesce(p_review->>'name', '')), '') is null
     or nullif(btrim(coalesce(p_review->>'content', '')), '') is null then
    return jsonb_build_object('status', 'invalid');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('submit_review:' || v_email, 0));

  select count(*), min(created_at) into v_count, v_oldest
  from public.reviews
  where created_at > now() - make_interval(secs => p_window_seconds) and lower(email) = v_email;

  if v_count >= p_max then
    return jsonb_build_object(
      'status', 'limited',
      'retry_after_seconds',
      greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_window_seconds) - now())))::int)
    );
  end if;

  -- Always pending and unverified: visitors can never publish.
  insert into public.reviews (name, email, role, company, project, rating, content, status, is_verified)
  values (
    p_review->>'name', v_email, nullif(p_review->>'role', ''), nullif(p_review->>'company', ''),
    nullif(p_review->>'project', ''), coalesce(nullif(p_review->>'rating', '')::int, 5), p_review->>'content',
    'pending', false
  )
  returning id into v_id;

  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

revoke execute on function public.submit_lead(jsonb, int, int) from public, anon, authenticated;
revoke execute on function public.submit_review(jsonb, int, int) from public, anon, authenticated;
grant execute on function public.submit_lead(jsonb, int, int) to service_role;
grant execute on function public.submit_review(jsonb, int, int) to service_role;

commit;
