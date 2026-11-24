-- CONTAINMENT, ALL IN ONE TRANSACTION. Run in the SQL Editor. Either every statement applies or none does.
-- (Each source migration is shown below with its own begin/commit removed, wrapped by this single begin/commit.)
-- Contents, in order: atomic submit_lead/submit_review functions, containment of public access, repair of
-- signed-in policies, explicit grants, removal of leftover user_roles write policies, anonymous write/read closure
-- on leads/clients/reviews, function search_path hardening.
-- REQUIRES the combined contact/review form code (server-side, validated, limited) to be deployed FIRST.
-- ROLLBACK: supabase/verify/rollback_from_snapshot.sql, built from a snapshot taken BEFORE running this file.

begin;

-- ==== 20261121000002_atomic_public_submissions.sql ====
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

-- ==== 20261122000002_containment_public_access.sql ====
-- CONTAINMENT for live public access. Smallest change that keeps the CURRENTLY DEPLOYED code working.
--
-- Keeps (needed by production code as deployed today):
--   * anon INSERT on leads, clients, reviews      -> public contact form, review form
--   * anon SELECT on approved reviews only         -> testimonials
--   * anon EXECUTE on share-link RPCs              -> invoice / proposal share pages
--   * authenticated policies on business tables    -> admin panel and mobile app (signed-in users)
--   * user_roles own-row SELECT and FCM own-row    -> mobile role check and push registration
--
-- Removes:
--   * any policy that applies to anon/public for SELECT, UPDATE, DELETE or ALL on business tables
--   * anon read of pending reviews and of reviewer emails (only approved rows stay visible)
--   * all anon access to fcm_tokens and user_roles
--   * anon write access to user_roles
--   * anon EXECUTE on list_users_with_roles, set_user_role, decision_accuracy
--
-- NOT in this file (needs code deploy first): removing the reviewer email column from the testimonial query,
-- and making signed-in users staff-only. See docs/production-containment.md.
-- ROLLBACK: supabase/verify/rollback_20261122000002_containment.sql

-- 1. Drop public/anon policies that allow read, update or delete on business tables.
do $$
declare
  t text;
  pol record;
begin
  foreach t in array array['leads','clients','proposals','invoices','projects','bank_accounts','reviews','sent_emails','fcm_tokens','user_roles']
  loop
    for pol in
      select policyname, cmd, roles from pg_policies
      where schemaname = 'public' and tablename = t
    loop
      if (pol.roles @> array['public']::name[] or pol.roles @> array['anon']::name[])
         and pol.cmd in ('SELECT', 'UPDATE', 'DELETE', 'ALL') then
        execute format('drop policy if exists %I on public.%I', pol.policyname, t);
      end if;
    end loop;
  end loop;
end $$;

-- 2. user_roles: any policy applying to public/anon (including the select-own policy) is dropped above.
--    Recreate own-row read for signed-in users only. Writes happen only via service role or the set_user_role RPC.
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles for select to authenticated
  using (user_id = auth.uid());
revoke insert, update, delete, truncate on public.user_roles from anon, authenticated;
revoke all on public.user_roles from anon;

-- 3. fcm_tokens: own-row management for signed-in users only (mobile push registration).
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.fcm_tokens from anon;

-- 4. reviews: anon may read approved reviews only. Pending reviews never leave the database.
drop policy if exists "Anyone can view approved reviews" on public.reviews;
create policy "Anyone can view approved reviews" on public.reviews for select to anon, authenticated
  using (status = 'approved');

-- 5. Anon may still submit leads, clients and reviews (current contact and review forms need it).
--    Those insert policies are left as they are (with check (true)).

-- 6. Anon must not run the staff/roles RPCs. Signed-in mobile users keep them.
revoke execute on function public.list_users_with_roles() from anon;
revoke execute on function public.set_user_role(uuid, text) from anon;
do $$
begin
  if exists (select 1 from pg_proc where proname = 'decision_accuracy') then
    execute 'revoke execute on function public.decision_accuracy() from anon';
  end if;
end $$;

-- 7. Anon read/update/delete grants on business tables (RLS would block these anyway; this is defence in depth).
revoke select, update, delete on public.leads, public.clients, public.proposals, public.invoices,
  public.projects, public.bank_accounts, public.sent_emails from anon;

-- ==== 20261122000003_containment_grants_fix.sql ====
-- Follow-up to 20261122000002_containment_public_access.sql.
-- 1. Function EXECUTE is granted to PUBLIC by default, so revoking from anon alone does not work. Revoke from
--    public and anon, and grant back only to authenticated (mobile app, signed in) or service_role (server).
-- 2. Make the public form grants explicit instead of relying on the platform defaults:
--    anon may INSERT leads, clients and reviews (contact and review forms) and SELECT reviews (RLS limits this
--    to approved rows).

grant insert on public.leads, public.clients, public.reviews to anon;
grant select on public.reviews to anon;

revoke execute on function public.list_users_with_roles() from public, anon;
grant execute on function public.list_users_with_roles() to authenticated;

revoke execute on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_proc where proname = 'decision_accuracy') then
    execute 'revoke execute on function public.decision_accuracy() from public, anon, authenticated';
    execute 'grant execute on function public.decision_accuracy() to service_role';
  end if;
end $$;

-- ==== 20261122000004_restore_authenticated_policies.sql ====
-- REPAIR for 20261122000002. That migration dropped signed-in policies too: policies created without "TO"
-- are stored as "public", so they looked like anonymous policies. This restores them, scoped to "authenticated",
-- with the same expressions as the original migrations. Admin panel and mobile app need these.
-- Apply after 20261122000002 and 20261122000003. Anonymous access stays removed.

-- leads
drop policy if exists "Authenticated users can view leads" on public.leads;
create policy "Authenticated users can view leads" on public.leads for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update leads" on public.leads;
create policy "Authenticated users can update leads" on public.leads for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete leads" on public.leads;
create policy "Authenticated users can delete leads" on public.leads for delete to authenticated using (auth.role() = 'authenticated');

-- clients
drop policy if exists "Authenticated users can view clients" on public.clients;
create policy "Authenticated users can view clients" on public.clients for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can insert clients" on public.clients;
create policy "Authenticated users can insert clients" on public.clients for insert to authenticated with check (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update clients" on public.clients;
create policy "Authenticated users can update clients" on public.clients for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete clients" on public.clients;
create policy "Authenticated users can delete clients" on public.clients for delete to authenticated using (auth.role() = 'authenticated');

-- proposals, invoices, projects, bank_accounts (same four operations each)
do $$
declare
  t text;
begin
  foreach t in array array['proposals','invoices','projects','bank_accounts']
  loop
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can view ' || t, t);
    execute format('create policy %I on public.%I for select to authenticated using (auth.role() = ''authenticated'')', 'Authenticated users can view ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can insert ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (auth.role() = ''authenticated'')', 'Authenticated users can insert ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can update ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using (auth.role() = ''authenticated'')', 'Authenticated users can update ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can delete ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using (auth.role() = ''authenticated'')', 'Authenticated users can delete ' || t, t);
  end loop;
end $$;

-- reviews (signed-in staff see and moderate all reviews; anonymous visitors see approved only, set elsewhere)
drop policy if exists "Authenticated users can view all reviews" on public.reviews;
create policy "Authenticated users can view all reviews" on public.reviews for select to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can update reviews" on public.reviews;
create policy "Authenticated users can update reviews" on public.reviews for update to authenticated using (auth.role() = 'authenticated');
drop policy if exists "Authenticated users can delete reviews" on public.reviews;
create policy "Authenticated users can delete reviews" on public.reviews for delete to authenticated using (auth.role() = 'authenticated');

-- sent_emails
drop policy if exists "Authenticated can manage sent_emails" on public.sent_emails;
create policy "Authenticated can manage sent_emails" on public.sent_emails for all to authenticated using (auth.role() = 'authenticated');

-- ==== 20261122000005_authenticated_grants.sql ====
-- Make the signed-in (authenticated) table grants explicit. Row-level policies still decide who sees or changes
-- which rows. Staging was missing these grants, so signed-in admin and mobile users got "permission denied".
-- Production normally has them from platform defaults; this makes the result the same everywhere and is safe to
-- re-run (granting an existing privilege does nothing).
-- Anonymous grants are NOT changed here.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.leads, public.clients, public.proposals, public.invoices,
  public.projects, public.bank_accounts, public.reviews, public.sent_emails to authenticated;

-- user_roles: signed-in users may only READ (own row via policy). Writes go through the service role / RPC.
grant select on public.user_roles to authenticated;

-- fcm_tokens: signed-in users manage their own rows (policy enforces own-row).
grant select, insert, update, delete on public.fcm_tokens to authenticated;

-- ==== 20261122000006_service_role_grants.sql ====
-- Make the server-side (service_role) table grants explicit. The service role bypasses row-level policies, but
-- PostgreSQL still needs table privileges. Staging was missing them, so server actions (invites, role changes,
-- notifications, webhooks) would fail there. Production normally has them from platform defaults.
-- Safe to re-run. Anonymous and signed-in grants are NOT changed here.

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Tables created later in this migration set also need the same grant.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;

-- ==== 20261122000011_containment_remove_user_roles_write_policies.sql ====
-- Remove leftover signed-in INSERT/UPDATE/DELETE policies on user_roles. Grants are already revoked, so these were
-- never usable, but they should not exist. Own-row SELECT policy is kept.

drop policy if exists "user_roles_insert_auth" on public.user_roles;
drop policy if exists "user_roles_update_auth" on public.user_roles;
drop policy if exists "user_roles_delete_auth" on public.user_roles;

-- ==== 20261122000014_close_anon_writes_and_harden.sql ====
-- Final containment steps. REQUIRES the combined code (service-role contact form + reviews, validated and limited)
-- to be live first: the old forms insert as the anonymous role and would stop working.
--
-- 1. Anonymous visitors can no longer write directly: the public forms go through the server (service role),
--    which validates input and forces status/source/is_verified. This also removes forged-field inserts over REST.
-- 2. Anonymous visitors can no longer read reviews at all. Testimonials are fetched by the server with explicit
--    columns (no reviewer email). The public_reviews view (Security Advisor ERROR) is not needed and is removed.
-- 3. SECURITY DEFINER functions get a fixed search_path (Security Advisor WARN).

revoke insert on public.leads, public.clients, public.reviews from anon;
drop policy if exists "Anyone can insert leads" on public.leads;
drop policy if exists "Anyone can insert clients" on public.clients;
drop policy if exists "Anyone can insert reviews" on public.reviews;

revoke select on public.reviews from anon;
drop policy if exists "Anyone can view approved reviews" on public.reviews;
drop policy if exists "Anyone can view reviews" on public.reviews;
drop view if exists public.public_reviews;

alter function public.get_invoice_with_client(bigint, text) set search_path = public;
alter function public.get_proposal_with_lead(bigint, text) set search_path = public;
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'decision_accuracy') then
    execute 'alter function public.decision_accuracy() set search_path = public';
  end if;
end $$;

-- 15. fcm_tokens: remove the policy that let every role (including anon) read and change all device tokens.
--     The own-row policy stays for authenticated (mobile app and /api/fcm use the caller's own JWT).
--     Security part of supabase/migrations/20261121000001_harden_user_roles_and_fcm_rls.sql only. The
--     fcm_tokens_claim trigger from that file is NOT included (behaviour change, separate review).
drop policy if exists "Service role can manage all FCM tokens" on public.fcm_tokens;
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 16. Anonymous holds no table privileges on public. RLS does not stop TRUNCATE, and decisions,
--     notifications and client_checklists have no policies. Share links use SECURITY DEFINER
--     functions (EXECUTE only), so they do not need table privileges.
revoke all on all tables in schema public from anon;

commit;
