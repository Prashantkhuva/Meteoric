-- Let the server-side service role manage integration keys (used by scripts/integration-keys.mjs).
-- anon/authenticated still have no access.
begin;
grant select, insert, update on public.integration_keys to service_role;
commit;
