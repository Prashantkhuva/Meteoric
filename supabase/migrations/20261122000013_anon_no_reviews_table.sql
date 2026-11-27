-- Anonymous visitors must not read the reviews TABLE (it holds reviewer emails and pending reviews).
-- Testimonials read the public_reviews VIEW instead (approved rows, no email), created in 20261122000007.
-- Requires the testimonial code change (reads public_reviews) to be live first; the old code selects from the table.
-- Anonymous INSERT into reviews stays (the review form), limited to pending/unverified by 20261122000007.
begin;
revoke select on public.reviews from anon;
commit;
