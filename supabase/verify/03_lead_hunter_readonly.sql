-- Lead Hunter Phase 1: read-only verification. Only select statements, so it can be run on a test database
-- (or, if the owner chooses, in the Supabase SQL editor) after the files in supabase/proposed/lead-hunter/ are applied.
-- Expected results are in docs/lead-hunter-phase-1-runbook.md.

-- 1. The five tables exist, row level security is on, and it is not forced.
select c.relname, c.relrowsecurity as rls_on, c.relforcerowsecurity as rls_forced
  from pg_class c
 where c.relnamespace = 'public'::regnamespace
   and c.relname in ('prospects', 'prospect_activities', 'search_jobs', 'campaigns', 'do_not_contact')
 order by 1;

-- 2. Policies: only authenticated (superadmin/admin check) and lead_hunter_worker, never anon or public.
select tablename, policyname, cmd, roles::text as roles
  from pg_policies
 where schemaname = 'public'
   and tablename in ('prospects', 'prospect_activities', 'search_jobs', 'campaigns', 'do_not_contact')
 order by 1, 2;

-- 3. Table privileges: anon and service_role must not appear; do_not_contact shows select for authenticated only.
select table_name, grantee, privilege_type
  from information_schema.role_table_grants
 where table_schema = 'public'
   and table_name in ('prospects', 'prospect_activities', 'search_jobs', 'campaigns', 'do_not_contact')
   and grantee <> 'postgres'
 order by 1, 2, 3;

-- 4. Column privileges on prospects: phone_key, email_key, domain_key, duplicate_of, and status as an input column must not appear.
select grantee, privilege_type, column_name
  from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'prospects' and grantee <> 'postgres'
 order by 1, 2, 3;

-- 5. The worker role: no login yet, no superuser, no bypass of row level security, member of no other role.
select r.rolname, r.rolsuper, r.rolbypassrls, r.rolcanlogin,
       (select count(*) from pg_auth_members m where m.member = r.oid) as member_of
  from pg_roles r
 where r.rolname = 'lead_hunter_worker';

-- 6. Triggers on the new tables (guard, propagation, permanence, touch).
select tgrelid::regclass::text as table_name, tgname
  from pg_trigger
 where not tgisinternal
   and tgrelid::regclass::text in ('prospects', 'prospect_activities', 'search_jobs', 'campaigns', 'do_not_contact')
 order by 1, 2;

-- 7. Row counts. After the seed: prospects 6, prospect_activities 6, do_not_contact 0 on a fresh test database.
select 'prospects' as table_name, count(*) as n from public.prospects
union all select 'prospect_activities', count(*) from public.prospect_activities
union all select 'search_jobs', count(*) from public.search_jobs
union all select 'campaigns', count(*) from public.campaigns
union all select 'do_not_contact', count(*) from public.do_not_contact
order by 1;

-- 8. Functions in public that PUBLIC or anon may run. After 05_ only the share-link functions should remain, via anon.
select p.oid::regprocedure::text as sig,
       case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as who
  from pg_proc p
 cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
 where p.pronamespace = 'public'::regnamespace
   and a.privilege_type like 'EXEC%'
   and (a.grantee = 0 or a.grantee::regrole::text = 'anon')
 order by 1, 2;

-- 9. Privileges on the two share-link functions. Before 05_ an entry starting "=X/" (PUBLIC) is present; after 05_ it is gone.
select p.oid::regprocedure::text as sig, p.proacl::text as acl
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('get_invoice_with_client', 'get_proposal_with_lead')
 order by 1;
