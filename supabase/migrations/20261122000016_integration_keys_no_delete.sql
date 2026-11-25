-- Remove DELETE on integration_keys from service_role.
-- The default privileges for new tables in schema public grant service_role full access, so it
-- received DELETE on integration_keys even though 20261122000001 granted only select, insert, update.
-- Keys are revoked (revoked_at is set), never deleted, so DELETE is not needed.
-- PUBLIC, anon and authenticated do not have DELETE. Table owner (postgres) is unchanged.
-- ROLLBACK: grant delete on public.integration_keys to service_role;

begin;

revoke delete on public.integration_keys from service_role;

commit;
