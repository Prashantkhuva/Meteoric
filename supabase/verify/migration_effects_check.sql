-- READ-ONLY. For each migration version: is its EFFECT present? (true/false). No data is read.
-- Only catalog metadata is queried (pg_policies, pg_proc, pg_trigger, pg_views, information_schema grants,
-- has_table_privilege / has_function_privilege). No table rows are selected.
-- Use this before marking any version as applied in supabase_migrations. A version is marked
-- applied only when EVERY row for it is true. Rows for 20261122000002..0006 are final-state checks.
select * from (values
  -- 20261121000001: FCM claim trigger, not in containment. Expected FALSE until separately approved.
  ('20261121000001', 'fcm_tokens_claim trigger present (expected false)',
     exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relname='fcm_tokens' and t.tgname='fcm_tokens_claim')),

  -- 20261121000002: atomic submit functions, service_role only.
  ('20261121000002', 'submit_lead and submit_review exist',
     exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='submit_lead')
     and exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='submit_review')),
  ('20261121000002', 'submit_lead and submit_review: anon cannot execute',
     not has_function_privilege('anon', 'public.submit_lead(jsonb,integer,integer)', 'execute')
     and not has_function_privilege('anon', 'public.submit_review(jsonb,integer,integer)', 'execute')),

  -- 20261122000002: policies and anon FCM/user_roles closure.
  ('20261122000002', 'user_roles_select_own policy exists for authenticated',
     exists (select 1 from pg_policies where schemaname='public' and tablename='user_roles' and policyname='user_roles_select_own' and roles @> array['authenticated']::name[])),
  ('20261122000002', 'own-row FCM policy exists for authenticated',
     exists (select 1 from pg_policies where schemaname='public' and tablename='fcm_tokens' and policyname='Users can manage own FCM tokens' and roles @> array['authenticated']::name[])),
  ('20261122000002', 'anon has no privileges on fcm_tokens or user_roles',
     not has_table_privilege('anon', 'public.fcm_tokens', 'select,insert,update,delete')
     and not has_table_privilege('anon', 'public.user_roles', 'select,insert,update,delete')),

  -- 20261122000003: staff RPC grants.
  ('20261122000003', 'list_users_with_roles and set_user_role: anon cannot execute',
     not has_function_privilege('anon', 'public.list_users_with_roles()', 'execute')
     and not has_function_privilege('anon', 'public.set_user_role(uuid,text)', 'execute')),
  ('20261122000003', 'list_users_with_roles and set_user_role: authenticated can execute (mobile app)',
     has_function_privilege('authenticated', 'public.list_users_with_roles()', 'execute')
     and has_function_privilege('authenticated', 'public.set_user_role(uuid,text)', 'execute')),
  ('20261122000003', 'decision_accuracy: anon and authenticated cannot execute',
     not has_function_privilege('anon', 'public.decision_accuracy()', 'execute')
     and not has_function_privilege('authenticated', 'public.decision_accuracy()', 'execute')),

  -- 20261122000004: restored authenticated policies.
  ('20261122000004', 'leads: authenticated view/update/delete policies exist',
     exists (select 1 from pg_policies where schemaname='public' and tablename='leads' and policyname='Authenticated users can view leads' and roles @> array['authenticated']::name[])
     and exists (select 1 from pg_policies where schemaname='public' and tablename='leads' and policyname='Authenticated users can update leads' and roles @> array['authenticated']::name[])
     and exists (select 1 from pg_policies where schemaname='public' and tablename='leads' and policyname='Authenticated users can delete leads' and roles @> array['authenticated']::name[])),
  ('20261122000004', 'clients: authenticated view/insert policies exist',
     exists (select 1 from pg_policies where schemaname='public' and tablename='clients' and policyname='Authenticated users can view clients' and roles @> array['authenticated']::name[])
     and exists (select 1 from pg_policies where schemaname='public' and tablename='clients' and policyname='Authenticated users can insert clients' and roles @> array['authenticated']::name[])),
  ('20261122000004', 'reviews and sent_emails: authenticated policies exist',
     exists (select 1 from pg_policies where schemaname='public' and tablename='reviews' and policyname='Authenticated users can view all reviews' and roles @> array['authenticated']::name[])
     and exists (select 1 from pg_policies where schemaname='public' and tablename='sent_emails' and policyname='Authenticated can manage sent_emails' and roles @> array['authenticated']::name[])),

  -- 20261122000005: explicit authenticated grants.
  ('20261122000005', 'authenticated: select only on user_roles (no write)',
     has_table_privilege('authenticated', 'public.user_roles', 'select')
     and not has_table_privilege('authenticated', 'public.user_roles', 'insert,update,delete')),
  ('20261122000005', 'authenticated: select/insert/update/delete on fcm_tokens',
     has_table_privilege('authenticated', 'public.fcm_tokens', 'select,insert,update,delete')),

  -- 20261122000006: service_role table and function grants.
  ('20261122000006', 'service_role: select/insert/update/delete on leads and clients',
     has_table_privilege('service_role', 'public.leads', 'select,insert,update,delete')
     and has_table_privilege('service_role', 'public.clients', 'select,insert,update,delete')),
  ('20261122000006', 'service_role: execute on submit_lead',
     has_function_privilege('service_role', 'public.submit_lead(jsonb,integer,integer)', 'execute')),

  -- 20261122000011: no user_roles write policies.
  ('20261122000011', 'user_roles: no insert/update/delete policies for signed-in users',
     not exists (select 1 from pg_policies where schemaname='public' and tablename='user_roles' and policyname in ('user_roles_insert_auth','user_roles_update_auth','user_roles_delete_auth'))),

  -- 20261122000014: anon read and write closure.
  ('20261122000014', 'anon: no public_reviews view',
     not exists (select 1 from pg_views where schemaname='public' and viewname='public_reviews')),
  ('20261122000014', 'anon: no insert on leads, clients, reviews',
     not has_table_privilege('anon', 'public.leads', 'insert')
     and not has_table_privilege('anon', 'public.clients', 'insert')
     and not has_table_privilege('anon', 'public.reviews', 'insert')),
  ('20261122000014', 'anon: no select on reviews',
     not has_table_privilege('anon', 'public.reviews', 'select')),

  -- Integration (not applied yet on production; expected FALSE until P3).
  ('20261121000003', 'integration_keys and integration_rate tables present',
     exists (select 1 from information_schema.tables where table_schema='public' and table_name='integration_keys')
     and exists (select 1 from information_schema.tables where table_schema='public' and table_name='integration_rate')),
  ('20261122000001', 'integration_leads() present; anon cannot execute',
     exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='integration_leads')
     and not has_function_privilege('anon', 'public.integration_leads(text,text,date,date,int,text)', 'execute'))
) as v(version, effect, present);
