-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter Phase 1, file 1 of 4.
-- Phone, email and website-domain normalization (stricter than Python in places: see docs/lead-hunter-phase-1-runbook.md), ported from Lead Hunter processing/normalize.py so the
-- Do-Not-Contact rules stay identical. Pinned to the Python behaviour by tests/rls/lead_hunter/golden_vectors.json.
-- These helpers return null (never '') when there is nothing to match on. No role may call them directly:
-- only the security-definer trigger functions in 03_do_not_contact.sql use them.

begin;

create or replace function public.lh_normalize_phone(p text)
returns text language plpgsql immutable set search_path = public as $$
declare d text;
begin
  if p is null then return null; end if;
  d := regexp_replace(p, '\D', '', 'g');
  if length(d) = 12 and d like '91%' then
    d := substr(d, 3);
  elsif length(d) = 11 and d like '0%' then
    d := substr(d, 2);
  end if;
  if length(d) >= 10 then return right(d, 10); end if;
  return null;
end $$;

-- Strip whitespace plus invisible characters at both ends: non-breaking spaces (U+00A0, U+2007, U+202F),
-- zero-width space / non-joiner / joiner (U+200B-U+200D), word joiner (U+2060) and the byte-order mark (U+FEFF).
-- Characters inside the value are left alone.
create or replace function public.lh_trim(p text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(p, '^[\s   ​‌‍⁠﻿]+|[\s   ​‌‍⁠﻿]+$', '', 'g')
$$;

create or replace function public.lh_normalize_email(p text)
returns text language sql immutable set search_path = public as $$
  select nullif(lower(public.lh_trim(p)), '')
$$;

-- Root host of a business website; null for a shared platform page (social sites, directories, link pages).
-- Mirrors normalize_url + extract_domain + business_domain: lowercase, default scheme, host only, one leading
-- "www." removed. A port stays part of the host, exactly as in Python.
create or replace function public.lh_business_domain(p text)
returns text language plpgsql immutable set search_path = public as $$
declare
  s text;
  host text;
  hostname text;
  h text;
  shared text[] := array[
    'facebook.com','instagram.com','twitter.com','x.com','linkedin.com','youtube.com','t.me',
    'whatsapp.com','wa.me','threads.net',
    'justdial.com','zomato.com','swiggy.com','sulekha.com','indiamart.com','tradeindia.com',
    'yellowpages.in','magicpin.in','dineout.co.in','burrp.com',
    'booking.com','makemytrip.com','goibibo.com','oyo.com','airbnb.com','hotels.com','agoda.com','expedia.com',
    'district.in','lbb.in','nearbuy.com','eazydiner.com',
    'yelp.com','tripadvisor.com','tripadvisor.in','urbanspoon.com','grubhub.com',
    'maps.google.com','google.com/maps',
    'google.com','g.page','goo.gl','maps.app.goo.gl','linktr.ee','bit.ly',
    'exportersindia.com','aajjo.com','tradeford.com','go4worldbusiness.com','wa.link','fb.com','fb.me'];
begin
  if p is null then return null; end if;
  s := lower(public.lh_trim(p));
  if s = '' then return null; end if;
  if s !~ '^https?://' then s := 'https://' || s; end if;
  host := substring(regexp_replace(s, '^https?://', '') from '^[^/?#]*');
  if left(host, 4) = 'www.' then host := substr(host, 5); end if;
  if host is null or host = '' then return null; end if;
  -- Only a real domain makes a key: dot-separated labels and an alphabetic ending such as .com or .in
  -- ("N/A", "-", "none", "localhost" and IP addresses give none). A port is allowed and kept, as in Python.
  hostname := regexp_replace(host, ':[0-9]+$', '');
  if hostname !~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,}|xn--[a-z0-9-]*[a-z0-9])$' then return null; end if;
  foreach h in array shared loop
    if hostname = h or right(hostname, length(h) + 1) = '.' || h then return null; end if;
  end loop;
  return host;
end $$;

revoke execute on function public.lh_trim(text), public.lh_normalize_phone(text), public.lh_normalize_email(text), public.lh_business_domain(text)
  from public, anon, authenticated, service_role;

commit;
