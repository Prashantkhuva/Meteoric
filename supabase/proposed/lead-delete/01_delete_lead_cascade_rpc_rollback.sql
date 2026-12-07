-- ROLLBACK for supabase/migrations/20261207000001_delete_lead_cascade_rpc.sql.
-- Removes the function only. Leads already deleted through it stay deleted (their activities too).
-- After this, deleteLead in app/admin/actions.ts must be reverted to the plain delete or it will fail.

begin;

drop function if exists public.delete_lead_with_links(bigint);

commit;
