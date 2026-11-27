-- Minimal rollback for migration 20261121000001 (use only if the FCM account-switch trigger causes a problem).
-- Removes ONLY the fcm_tokens_claim trigger and function. Every RLS lockdown stays in place:
--   * anon has no access to fcm_tokens or user_roles
--   * authenticated users see only their own fcm_tokens rows and their own user_roles row
--   * no authenticated writes to user_roles
-- Side effect: when a device changes account, the new account's token upsert conflicts with the old
-- account's row and is refused by RLS (no crash; the app cannot re-register that token until the old
-- session's row is gone). That is a functional degradation, not an exposure.
-- Do NOT use supabase/verify/rollback_20261121000001.sql unless an outage requires it: that file restores
-- the insecure policies (anon FCM access, any signed-in user able to write user_roles).

begin;

drop trigger if exists fcm_tokens_claim on public.fcm_tokens;
drop function if exists public.fcm_tokens_claim();

commit;
