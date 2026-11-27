-- READ-ONLY. Paste into the Supabase SQL editor (live) and compare with the migrations.
-- Nothing here modifies data.

-- 1. Every policy on the sensitive tables.
--    After the fix: user_roles has ONE policy (select, own row); fcm_tokens ONE (roles={authenticated}).
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('user_roles', 'fcm_tokens')
order by tablename, policyname;

-- 2. RLS enabled on every public table? (rls_on must be true)
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- 3. Table privileges held by anon/authenticated on those tables.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('user_roles', 'fcm_tokens')
  and grantee in ('anon', 'authenticated')
group by grantee, table_name
order by table_name, grantee;

-- 4. Who holds which role right now? Confirm it is exactly who you expect.
select user_id, role, can_manage_users, created_at from public.user_roles order by created_at;

-- 5. Migrations the live DB believes it applied (compare to supabase/migrations/*).
select version from supabase_migrations.schema_migrations order by version;

-- 6. Security-definer functions callable by anon/authenticated (review each).
select p.proname,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_run,
       has_function_privilege('authenticated', p.oid, 'execute') as authed_can_run
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
order by p.proname;

-- 7. Business tables whose policy is just "any logged-in user".
--    auth.role() = 'authenticated' means ANY account that can sign in, staff or not.
--    Also check Dashboard > Authentication > Providers: "Allow new users to sign up" should be OFF.
select tablename, policyname, cmd, qual
from pg_policies
where schemaname = 'public' and qual like '%authenticated%'
order by tablename, policyname;
