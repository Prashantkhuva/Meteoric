-- READ-ONLY production audit. Run in the PRODUCTION project's SQL Editor (Prashantkhuva's Project).
-- Every statement is a SELECT. No row contents, emails, keys or customer data are returned.
-- Paste the results back as-is; they contain policy definitions and counts only.

-- A. Which migrations the live database has recorded (versions only).
select version from supabase_migrations.schema_migrations order by version;

-- B. Row-level security on public tables (rls_on must be true for every business table).
select c.relname as table_name, c.relrowsecurity as rls_on, c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- C. Every policy on public tables and storage.objects (definitions only, no data).
select schemaname, tablename, policyname, cmd, roles, qual as using_expr, with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- D. Table privileges granted to anon and authenticated.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by grantee, table_name
order by table_name, grantee;

-- E. Functions (RPCs) that anon or authenticated can run, and whether they are SECURITY DEFINER.
select p.proname as function_name,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_run,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_run
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
order by p.proname;

-- F. Role counts only (no emails, no user ids).
select role, count(*) as holders from public.user_roles group by role order by role;

-- G. Push-token and rate-limit tables exist? (counts only)
select (select count(*) from public.fcm_tokens) as fcm_token_rows,
       (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'integration_keys') as integration_keys_table_exists;

-- H. Columns on sensitive tables (names only, to confirm the schema matches the repo).
select table_name, column_name
from information_schema.columns
where table_schema = 'public' and table_name in ('reviews', 'leads', 'user_roles', 'fcm_tokens')
order by table_name, ordinal_position;
