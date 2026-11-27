-- !!! DO NOT USE after the public-access containment. This older script re-opens anonymous access
-- !!! (anon insert/read on leads, clients, reviews and anon execute of staff functions).
-- !!! Use supabase/verify/rollback_staff_only_from_snapshot.sql instead (returns to the contained state).
-- Rollback for supabase/proposed/20261122000001_staff_only_rls.sql.
-- WARNING: restores the OLD, broad policies (any signed-in user = full access; anon can insert
-- leads/clients/reviews and read all reviews). Use only to recover from an outage.
-- The helper functions staff_role/is_staff/can_write are harmless and are left in place.
begin;

do $$
declare t text; pol record;
begin
  foreach t in array array['leads','clients','proposals','invoices','projects','bank_accounts','reviews']
  loop
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', pol.policyname, t);
    end loop;
    execute format('create policy "Authenticated users can view %1$s"   on public.%1$I for select using (auth.role() = ''authenticated'')', t);
    execute format('create policy "Authenticated users can insert %1$s" on public.%1$I for insert with check (auth.role() = ''authenticated'')', t);
    execute format('create policy "Authenticated users can update %1$s" on public.%1$I for update using (auth.role() = ''authenticated'')', t);
    execute format('create policy "Authenticated users can delete %1$s" on public.%1$I for delete using (auth.role() = ''authenticated'')', t);
    execute format('grant all on public.%I to anon', t);
  end loop;
end $$;

create policy "Anyone can insert leads"   on public.leads   for insert with check (true);
create policy "Anyone can insert clients" on public.clients for insert with check (true);
create policy "Anyone can insert reviews" on public.reviews for insert with check (true);
create policy "Anyone can view reviews"   on public.reviews for select using (true);

drop policy if exists "staff_all" on public.sent_emails;
create policy "Authenticated can manage sent_emails" on public.sent_emails for all using (auth.role() = 'authenticated');
grant all on public.sent_emails to anon;

drop policy if exists "staff_upload_email_attachments" on storage.objects;
drop policy if exists "staff_read_email_attachments" on storage.objects;
create policy "Authenticated can upload email attachments" on storage.objects for insert
  with check (bucket_id = 'email-attachments' and auth.role() = 'authenticated');
create policy "Authenticated can read email attachments" on storage.objects for select
  using (bucket_id = 'email-attachments' and auth.role() = 'authenticated');

drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant execute on function public.list_users_with_roles(), public.set_user_role(uuid, text), public.decision_accuracy() to anon;
-- list_users_with_roles body: re-run the definition from supabase/migrations/20260825000002_user_rpcs_for_mobile.sql
-- if the guarded version causes trouble.

commit;
