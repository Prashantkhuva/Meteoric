-- PROPOSED (not in supabase/migrations on purpose). Adds the superadmin check to list_users_with_roles.
-- Reverse: 02_list_users_superadmin_only_rollback.sql. Apply to the test project first; production only with approval.
--
-- Why: the function is SECURITY DEFINER and had no caller check, so any signed-in account could list every
-- staff row (email, name, role, permission flags). The check is the same one set_user_role already uses.
-- Same signature and columns as before. Callers without a superadmin row get an error, not an empty list.

begin;

create or replace function public.list_users_with_roles()
returns table(
  user_id uuid,
  email text,
  full_name text,
  role text,
  can_manage_users boolean,
  can_send_emails boolean,
  onboarding_completed boolean,
  created_at timestamp with time zone
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  -- Qualified on purpose: user_id and role are OUT parameters here, bare names are ambiguous.
  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role = 'superadmin'
  ) then
    raise exception 'Only superadmin can list users' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    u.email::text,
    coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1))::text,
    ur.role::text,
    ur.can_manage_users,
    ur.can_send_emails,
    ur.onboarding_completed,
    u.created_at
  from auth.users u
  left join public.user_roles ur on ur.user_id = u.id
  where u.id in (
    select x.user_id from public.user_roles x
    union
    select auth.uid()
  )
  order by
    case ur.role
      when 'superadmin' then 0
      when 'admin' then 1
      when 'speaker' then 2
      else 3
    end,
    u.created_at asc;
end;
$function$;

commit;
