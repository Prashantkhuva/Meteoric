-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- Make the server-side (service_role) table grants explicit. The service role bypasses row-level policies, but
-- PostgreSQL still needs table privileges. Staging was missing them, so server actions (invites, role changes,
-- notifications, webhooks) would fail there. Production normally has them from platform defaults.
-- Safe to re-run. Anonymous and signed-in grants are NOT changed here.

begin;

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Tables created later in this migration set also need the same grant.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;

commit;
