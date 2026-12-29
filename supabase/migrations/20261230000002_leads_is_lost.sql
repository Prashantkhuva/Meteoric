-- Lets the lead list sort lost leads after the rest, with paging that stays correct.
-- Additive: a computed column nothing writes to. Rollback: alter table public.leads drop column is_lost;

alter table public.leads
  add column if not exists is_lost boolean generated always as (status = 'lost') stored;
