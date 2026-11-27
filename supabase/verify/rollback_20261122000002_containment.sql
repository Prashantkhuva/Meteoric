-- ROLLBACK for 20261122000002 + 20261122000003 + 20261122000004 (containment).
-- WARNING: this RESTORES the public exposure (anonymous read of reviews and FCM tokens, anonymous execute of
-- staff RPCs). Use only if the containment breaks a live flow and you cannot fix it forward.
-- Signed-in policies (restored by 20261122000004) are NOT removed.
begin;

-- reviews: anonymous read of ALL reviews, as before
drop policy if exists "Anyone can view approved reviews" on public.reviews;
drop policy if exists "Anyone can view reviews" on public.reviews;
create policy "Anyone can view reviews" on public.reviews for select using (true);

-- fcm_tokens: public policies as before (insecure)
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Service role can manage all FCM tokens" on public.fcm_tokens;
create policy "Service role can manage all FCM tokens" on public.fcm_tokens for all using (true) with check (true);
grant all on public.fcm_tokens to anon;

-- user_roles: anonymous select of own row (no effect for anon) and the broad write policies (insecure)
drop policy if exists "user_roles_select_own" on public.user_roles;
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles for select using (user_id = auth.uid());
drop policy if exists "user_roles_insert_auth" on public.user_roles;
create policy "user_roles_insert_auth" on public.user_roles for insert with check (auth.uid() is not null);
drop policy if exists "user_roles_update_auth" on public.user_roles;
create policy "user_roles_update_auth" on public.user_roles for update using (auth.uid() is not null) with check (auth.uid() is not null);
drop policy if exists "user_roles_delete_auth" on public.user_roles;
create policy "user_roles_delete_auth" on public.user_roles for delete using (auth.uid() is not null);
grant insert, update, delete on public.user_roles to authenticated;

-- anonymous table grants and RPC execute, as platform defaults
grant select, update, delete on public.leads, public.clients, public.proposals, public.invoices,
  public.projects, public.bank_accounts, public.sent_emails to anon;
grant execute on function public.list_users_with_roles() to public;
grant execute on function public.set_user_role(uuid, text) to public;

commit;
