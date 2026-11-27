-- Rollback for 20261121000001_harden_user_roles_and_fcm_rls.sql.
-- WARNING: restores the INSECURE policies. Use only to recover from an outage,
-- then re-apply a corrected fix.
begin;

drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles for select using (user_id = auth.uid());
create policy "user_roles_insert_auth" on public.user_roles for insert with check (auth.uid() is not null);
create policy "user_roles_update_auth" on public.user_roles for update using (auth.uid() is not null) with check (auth.uid() is not null);
create policy "user_roles_delete_auth" on public.user_roles for delete using (auth.uid() is not null);
grant insert, update, delete on public.user_roles to authenticated;

drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Service role can manage all FCM tokens" on public.fcm_tokens for all using (true) with check (true);
grant all on public.fcm_tokens to anon;

drop trigger if exists fcm_tokens_claim on public.fcm_tokens;
drop function if exists public.fcm_tokens_claim();

commit;
