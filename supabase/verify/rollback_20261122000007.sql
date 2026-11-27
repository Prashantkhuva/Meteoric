-- ROLLBACK for 20261122000007_reviews_insert_and_public_view.sql. Restores the earlier permissive insert policy
-- (anonymous visitors could submit pre-approved reviews). Use only if the review form breaks.
begin;
drop policy if exists "Anyone can insert reviews" on public.reviews;
create policy "Anyone can insert reviews" on public.reviews for insert with check (true);
drop view if exists public.public_reviews;
commit;
