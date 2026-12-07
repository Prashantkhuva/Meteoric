-- Delete a lead together with its links, in one transaction.
-- Why: lead_activities.lead_id is "on delete restrict" and sent_emails.lead_id has no action, so a plain
-- DELETE on leads failed with a foreign key error whenever the lead had any activity or sent email.
-- proposals.lead_id is already "on delete set null"; it is unlinked here too so the behaviour is explicit.
--
-- SECURITY DEFINER, not invoker (deliberate): lead_activities is append-only for signed-in users
-- (20261123000001 grants authenticated SELECT only), so an invoker function could never delete its rows.
-- Widening that grant would let any admin delete the audit trail straight through PostgREST. Instead the role
-- check is INSIDE the function (same pattern as log_lead_activity): only superadmin and admin rows in
-- user_roles pass, everyone else gets 42501. Fixed search_path; execute for authenticated only.
-- Reverse: supabase/proposed/lead-delete/01_delete_lead_cascade_rpc_rollback.sql

begin;

create or replace function public.delete_lead_with_links(p_lead_id bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_deleted integer;
begin
  select ur.role into v_role from public.user_roles ur where ur.user_id = auth.uid();
  if v_role is null or v_role not in ('superadmin', 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  delete from public.lead_activities where lead_id = p_lead_id;
  update public.sent_emails set lead_id = null where lead_id = p_lead_id;
  update public.proposals set lead_id = null where lead_id = p_lead_id;
  delete from public.leads where id = p_lead_id;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.delete_lead_with_links(bigint) from public, anon;
grant execute on function public.delete_lead_with_links(bigint) to authenticated;

commit;
