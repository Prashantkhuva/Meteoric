-- READ-ONLY snapshot of the CURRENT policies and grants. Run in the production SQL Editor BEFORE any containment.
-- Output: ONE cell containing SQL statements that recreate exactly what exists now.
-- Save the output with your backup (keep it private). Paste it into rollback_from_snapshot.sql where marked.
-- Contains policy expressions and grant lists only. No rows, no emails, no keys.

select string_agg(stmt, E'\n' order by ord, stmt) as snapshot_sql
from (
  -- 0. view definitions (views are dropped by the rollback and must be recreated before their grants)
  select 0 as ord,
         format('create or replace view %I.%I as %s', n.nspname, c.relname, pg_get_viewdef(c.oid, true)) as stmt
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'

  union all

  -- 1. policies in the public schema
  select 1 as ord,
         format('create policy %I on %I.%I as %s for %s to %s%s%s;',
                policyname, schemaname, tablename, permissive, cmd,
                array_to_string(roles, ', '),
                coalesce(' using (' || qual || ')', ''),
                coalesce(' with check (' || with_check || ')', '')) as stmt
  from pg_policies
  where schemaname = 'public'

  union all

  -- 2. table privileges for public, anon, authenticated, service_role (read from the ACL itself)
  select 2,
         format('grant %s on table %I.%I to %s;', string_agg(x.priv, ', ' order by x.priv), n.nspname, c.relname, x.g)
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral (
    select a.privilege_type as priv,
           case when a.grantee = 0 then 'public' else (select rolname from pg_roles where oid = a.grantee) end as g
    from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
  ) x
  where n.nspname = 'public' and c.relkind in ('r', 'v')
    and x.g in ('public', 'anon', 'authenticated', 'service_role')
  group by n.nspname, c.relname, x.g

  union all

  -- 3. function EXECUTE for public, anon, authenticated, service_role
  select 3,
         format('grant execute on function %I.%I(%s) to %s;', n.nspname, p.proname,
                pg_get_function_identity_arguments(p.oid), x.g)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral (
    select case when a.grantee = 0 then 'public' else (select rolname from pg_roles where oid = a.grantee) end as g
    from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where a.privilege_type = 'EXECUTE'
  ) x
  where n.nspname = 'public'
    and x.g in ('public', 'anon', 'authenticated', 'service_role')
) s;
