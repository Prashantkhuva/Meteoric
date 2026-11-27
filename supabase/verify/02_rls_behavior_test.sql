-- BEHAVIOUR TEST. Run ONLY against a local/branch database (e.g. `supabase start`),
-- never production. One transaction, rolled back at the end.
-- Creates throwaway users; expects an ordinary user cannot touch other users' roles/tokens.
begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'user-a@test.invalid', '', now(), now()),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'user-b@test.invalid', '', now(), now());
insert into public.user_roles (user_id, role, can_manage_users) values
  ('00000000-0000-0000-0000-0000000000a1', 'speaker', false),
  ('00000000-0000-0000-0000-0000000000b2', 'superadmin', true);
insert into public.fcm_tokens (user_id, token, platform) values
  ('00000000-0000-0000-0000-0000000000a1', 'tok-a', 'android'),
  ('00000000-0000-0000-0000-0000000000b2', 'tok-b', 'android');

-- Act as ordinary user A (speaker)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from public.user_roles;
  assert n = 1, format('A should see exactly 1 user_roles row, saw %s', n);

  begin
    update public.user_roles set role = 'superadmin' where user_id = auth.uid();
    get diagnostics n = row_count;
    assert n = 0, 'A must NOT be able to update user_roles';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.user_roles (user_id, role) values (auth.uid(), 'admin') on conflict do nothing;
    raise exception 'A must NOT be able to insert user_roles';
  exception when insufficient_privilege or check_violation then null; end;

  begin
    delete from public.user_roles where user_id <> auth.uid();
    get diagnostics n = row_count;
    assert n = 0, 'A must NOT be able to delete other roles';
  exception when insufficient_privilege then null; end;

  select count(*) into n from public.fcm_tokens;
  assert n = 1, format('A should see exactly 1 fcm token, saw %s', n);
  delete from public.fcm_tokens where token = 'tok-b';
  get diagnostics n = row_count;
  assert n = 0, 'A must NOT delete the token of B';
  update public.fcm_tokens set user_id = auth.uid() where token = 'tok-b';
  get diagnostics n = row_count;
  assert n = 0, 'A must NOT steal the token of B';

  update public.fcm_tokens set platform = 'ios' where token = 'tok-a';
  get diagnostics n = row_count;
  assert n = 1, 'A should update own token';
end $$;

-- Anonymous: nothing at all
reset role;
set local role anon;
do $$
declare n int;
begin
  begin
    select count(*) into n from public.fcm_tokens;
    assert n = 0, 'anon must see no fcm tokens';
  exception when insufficient_privilege then null; end;
  begin
    select count(*) into n from public.user_roles;
    assert n = 0, 'anon must see no roles';
  exception when insufficient_privilege then null; end;
end $$;

-- Superadmin B still works through the security-definer RPC (what mobile uses)
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
do $$
declare r json;
begin
  r := public.set_user_role('00000000-0000-0000-0000-0000000000a1', 'admin');
  assert (r->>'success')::boolean, format('superadmin RPC should succeed: %s', r);
end $$;

-- ...and a non-superadmin is refused by the RPC
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
declare r json;
begin
  -- A was just promoted to admin by B above; still not superadmin.
  r := public.set_user_role('00000000-0000-0000-0000-0000000000b2', 'speaker');
  assert r->>'error' is not null, 'non-superadmin must be refused by set_user_role';
end $$;

select 'ALL RLS CHECKS PASSED' as result;
rollback;
