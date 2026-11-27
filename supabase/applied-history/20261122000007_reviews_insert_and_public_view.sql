-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- Reviews: (1) stop anonymous visitors from submitting pre-approved or verified reviews,
--          (2) give the website a testimonial view with NO reviewer email.
-- The current review form already sends status='pending' and is_verified=false, so this does not change it.
-- The email column is NOT removed from anonymous reads here: the currently deployed testimonial query selects
-- all columns and would break. That step comes after the new code is live (see docs/production-containment.md).

begin;

-- (1) Anonymous insert must be pending and unverified.
drop policy if exists "Anyone can insert reviews" on public.reviews;
create policy "Anyone can insert reviews" on public.reviews for insert to anon, authenticated
  with check (status = 'pending' and is_verified = false);

-- (2) Public testimonial view: approved rows only, no email, no internal columns.
create or replace view public.public_reviews as
  select name, role, company, project, rating, content, is_verified, created_at
  from public.reviews
  where status = 'approved';

grant select on public.public_reviews to anon, authenticated;

commit;
