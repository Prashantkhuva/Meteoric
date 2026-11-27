-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- Anonymous visitors must not read the reviews TABLE (it holds reviewer emails and pending reviews).
-- Testimonials read the public_reviews VIEW instead (approved rows, no email), created in 20261122000007.
-- Requires the testimonial code change (reads public_reviews) to be live first; the old code selects from the table.
-- Anonymous INSERT into reviews stays (the review form), limited to pending/unverified by 20261122000007.
begin;
revoke select on public.reviews from anon;
commit;
