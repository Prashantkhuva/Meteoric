-- ROLLBACK for 02_list_users_superadmin_only.sql. Restores the original body (no caller check).
-- Only run if the guard must be removed; this reopens the staff list to any signed-in account.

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
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    u.id as user_id,
    u.email,
    coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)) as full_name,
    ur.role,
    ur.can_manage_users,
    ur.can_send_emails,
    ur.onboarding_completed,
    u.created_at
  from auth.users u
  left join public.user_roles ur on ur.user_id = u.id
  where u.id in (
    select user_id from public.user_roles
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
$function$;

commit;
