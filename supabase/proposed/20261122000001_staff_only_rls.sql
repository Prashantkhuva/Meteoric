-- PROPOSED (not in supabase/migrations on purpose, so no tooling applies it by accident).
-- Staff-only, role-aware RLS for all business tables. Review docs/staging-test-plan.md first.
--
-- PREREQUISITE (code): src/lib/actions.ts must use the service-role client for the public
--   lead form and public reviews BEFORE this runs, because this removes all anon access:
--   createLead, createReview (insert), getApprovedReviews (select explicit columns, no email).
--   Otherwise the website contact form and testimonials stop working.
--
-- Before:  any account that can sign in has full CRUD on every table below, and anon can
--          insert leads/clients/reviews (any status) and read ALL reviews incl. emails.
-- After:   anon: nothing. signed-in without a user_roles row: nothing.
--          speaker: read-only on leads/clients/proposals/invoices/projects/reviews; NO access to bank_accounts, sent_emails
--          or email attachments; no writes anywhere.
--          admin/superadmin: read + write everywhere. service role: unchanged (bypasses RLS).
--
-- Replace <OWNER_EMAIL> below with the superadmin login email before running.
-- ROLLBACK: supabase/verify/rollback_20261122000001.sql (restores the old broad policies)

begin;

-- 0. Lock-out guard: the owner is hard-coded as superadmin in app code and may have NO
--    user_roles row. Without a row, is_staff() would be false for the owner.
insert into public.user_roles (user_id, role, can_manage_users, can_send_emails)
select id, 'superadmin', true, true from auth.users
where lower(email) = lower('<OWNER_EMAIL>')
on conflict (user_id) do nothing;

do $$
begin
  if not exists (select 1 from public.user_roles where role = 'superadmin') then
    raise exception 'No superadmin row in user_roles: aborting to avoid locking everyone out';
  end if;
end $$;

-- 1. Role helpers (security definer so they can read user_roles despite its own RLS).
create or replace function public.staff_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.user_roles
  where user_id = auth.uid() and coalesce(can_view_all_data, true)
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_role() is not null
$$;

create or replace function public.can_write()
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_role() in ('admin', 'superadmin')
$$;

revoke execute on function public.staff_role(), public.is_staff(), public.can_write() from public, anon;
grant execute on function public.staff_role(), public.is_staff(), public.can_write() to authenticated;

-- 2. Replace every policy on the business tables (drops drifted/unknown ones too).
do $$
declare t text; pol record;
begin
  foreach t in array array['leads','clients','proposals','invoices','projects','bank_accounts','reviews','sent_emails']
  loop
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', pol.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);

    if t = 'sent_emails' then
      -- Admin/superadmin only (read and write). Speakers have no access.
      execute format('create policy "admin_all" on public.%I for all to authenticated using (public.can_write()) with check (public.can_write())', t);
    elsif t = 'bank_accounts' then
      -- Bank details: admin/superadmin only (read and write). Speakers have no access.
      execute format('create policy "admin_read"   on public.%I for select to authenticated using (public.can_write())', t);
      execute format('create policy "admin_insert" on public.%I for insert to authenticated with check (public.can_write())', t);
      execute format('create policy "admin_update" on public.%I for update to authenticated using (public.can_write()) with check (public.can_write())', t);
      execute format('create policy "admin_delete" on public.%I for delete to authenticated using (public.can_write())', t);
    else
      execute format('create policy "staff_read"   on public.%I for select to authenticated using (public.is_staff())', t);
      execute format('create policy "staff_insert" on public.%I for insert to authenticated with check (public.can_write())', t);
      execute format('create policy "staff_update" on public.%I for update to authenticated using (public.can_write()) with check (public.can_write())', t);
      execute format('create policy "staff_delete" on public.%I for delete to authenticated using (public.can_write())', t);
    end if;
  end loop;
end $$;

-- 3. Private email attachments bucket: staff only.
drop policy if exists "Authenticated can upload email attachments" on storage.objects;
drop policy if exists "Authenticated can read email attachments" on storage.objects;
drop policy if exists "staff_upload_email_attachments" on storage.objects;
drop policy if exists "staff_read_email_attachments" on storage.objects;
create policy "staff_upload_email_attachments" on storage.objects for insert to authenticated
  with check (bucket_id = 'email-attachments' and public.can_write());
create policy "staff_read_email_attachments" on storage.objects for select to authenticated
  using (bucket_id = 'email-attachments' and public.can_write());

-- 4. list_users_with_roles: anon could call it and list every staff email/role/name.
--    Now: anon/non-staff see only themselves; staff see all role holders.
create or replace function public.list_users_with_roles()
returns table (
  user_id uuid, email text, full_name text, role text,
  can_manage_users boolean, can_send_emails boolean, onboarding_completed boolean, created_at timestamptz
)
language sql security definer set search_path = public stable as $$
  select
    u.id, u.email,
    coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)),
    ur.role, ur.can_manage_users, ur.can_send_emails, ur.onboarding_completed, u.created_at
  from auth.users u
  left join public.user_roles ur on ur.user_id = u.id
  where u.id = auth.uid()
     or (public.is_staff() and u.id in (select user_id from public.user_roles))
  order by
    case ur.role when 'superadmin' then 0 when 'admin' then 1 when 'speaker' then 2 else 3 end,
    u.created_at asc;
$$;

revoke execute on function public.list_users_with_roles() from public, anon;
grant execute on function public.list_users_with_roles() to authenticated;
revoke execute on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;
revoke execute on function public.decision_accuracy() from public, anon;
-- get_invoice_with_client / get_proposal_with_lead stay anon-callable on purpose (share links).

-- 5. Push tokens: only staff may register a device (non-staff accounts could otherwise subscribe
--    to business notifications). Same own-row rule as before, plus is_staff().
drop policy if exists "Users can manage own FCM tokens" on public.fcm_tokens;
create policy "Users can manage own FCM tokens" on public.fcm_tokens for all to authenticated
  using (auth.uid() = user_id and public.is_staff())
  with check (auth.uid() = user_id and public.is_staff());

commit;
