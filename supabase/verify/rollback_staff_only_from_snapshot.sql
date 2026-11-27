-- ROLLBACK of the STAFF-ONLY RLS step, to the snapshot taken immediately BEFORE it (contained state, anon stays closed)
-- (generic text follows) ROLLBACK to the snapshot taken BEFORE the step (see snapshot_for_rollback.sql).
-- Step 1 removes the containment's policies and privileges on the affected tables and functions.
-- Step 2 recreates exactly what the snapshot recorded. service_role is never revoked.
-- Run in the production SQL Editor. It is one transaction: if any statement fails, nothing changes.
-- Use only if containment breaks a live flow. The rollback reopens the exposure the containment closed.

begin;

-- Step 1: clear policies and public/anon/authenticated privileges on the containment tables and public functions.
do $$
declare
  t text;
  p record;
begin
  -- public_reviews is created by the containment (not present before it), so the rollback removes it.
  drop view if exists public.public_reviews;

  foreach t in array array['leads','clients','proposals','invoices','projects','bank_accounts','reviews',
                           'sent_emails','fcm_tokens','user_roles']
  loop
    if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relname = t) then
      for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
        execute format('drop policy if exists %I on public.%I', p.policyname, t);
      end loop;
      execute format('revoke all on table public.%I from public, anon, authenticated', t);
    end if;
  end loop;

  for p in
    select n.nspname, pr.proname, pg_get_function_identity_arguments(pr.oid) as args
    from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke execute on function %I.%I(%s) from public, anon, authenticated', p.nspname, p.proname, p.args);
  end loop;
end $$;

-- Step 2: restore the snapshot. PASTE THE OUTPUT OF snapshot_for_rollback.sql BELOW THIS LINE.
-- PASTE-SNAPSHOT-HERE

-- Storage policies are outside the public-schema snapshot: restore the pre-staff-only versions.
drop policy if exists "staff_upload_email_attachments" on storage.objects;
drop policy if exists "staff_read_email_attachments" on storage.objects;
drop policy if exists "Authenticated can upload email attachments" on storage.objects;
drop policy if exists "Authenticated can read email attachments" on storage.objects;
create policy "Authenticated can upload email attachments" on storage.objects for insert to authenticated
  with check (bucket_id = 'email-attachments' and auth.role() = 'authenticated');
create policy "Authenticated can read email attachments" on storage.objects for select to authenticated
  using (bucket_id = 'email-attachments' and auth.role() = 'authenticated');
-- list_users_with_roles keeps the guarded body (non-staff see only themselves): stricter than before, safe to keep.

commit;
