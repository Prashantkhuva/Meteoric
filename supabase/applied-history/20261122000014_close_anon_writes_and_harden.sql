-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- Final containment steps. REQUIRES the combined code (service-role contact form + reviews, validated and limited)
-- to be live first: the old forms insert as the anonymous role and would stop working.
--
-- 1. Anonymous visitors can no longer write directly: the public forms go through the server (service role),
--    which validates input and forces status/source/is_verified. This also removes forged-field inserts over REST.
-- 2. Anonymous visitors can no longer read reviews at all. Testimonials are fetched by the server with explicit
--    columns (no reviewer email). The public_reviews view (Security Advisor ERROR) is not needed and is removed.
-- 3. SECURITY DEFINER functions get a fixed search_path (Security Advisor WARN).

begin;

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

commit;
