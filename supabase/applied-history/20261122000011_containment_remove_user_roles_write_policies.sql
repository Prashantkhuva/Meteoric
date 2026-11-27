-- HISTORY ONLY. NOT AN EXECUTABLE MIGRATION. DO NOT RUN.
-- Already applied to production during the 2026-11-22 containment work. Kept here as a record.
-- Not in supabase/migrations on purpose: no tool should replay it.

-- Remove leftover signed-in INSERT/UPDATE/DELETE policies on user_roles. Grants are already revoked, so these were
-- never usable, but they should not exist. Own-row SELECT policy is kept.
begin;
drop policy if exists "user_roles_insert_auth" on public.user_roles;
drop policy if exists "user_roles_update_auth" on public.user_roles;
drop policy if exists "user_roles_delete_auth" on public.user_roles;
commit;
