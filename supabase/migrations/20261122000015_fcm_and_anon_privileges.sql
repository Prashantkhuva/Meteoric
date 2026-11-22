-- Containment step 2 (FCM + anon privileges). Companion to containment_all_in_one.sql, sections 15-16.
begin;

-- 15. fcm_tokens: remove the policy that let every role (including anon) read and change all device tokens.
--     The own-row policy stays for authenticated (mobile app and /api/fcm use the caller's own JWT).
--     Security part of supabase/migrations/20261121000001_harden_user_roles_and_fcm_rls.sql only. The
--     fcm_tokens_claim trigger from that file is NOT included (behaviour change, separate review).
drop policy if exists "Service role can manage all FCM tokens" on public.fcm_tokens;
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 16. Anonymous holds no table privileges on public. RLS does not stop TRUNCATE, and decisions,
--     notifications and client_checklists have no policies. Share links use SECURITY DEFINER
--     functions (EXECUTE only), so they do not need table privileges.
revoke all on all tables in schema public from anon;

commit;
