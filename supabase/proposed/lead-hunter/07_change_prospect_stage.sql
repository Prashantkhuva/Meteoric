-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter funnel, file 7. DRAFT: not applied anywhere.
-- Changes one prospect's status and writes its status_change activity in ONE transaction (one function call).
--
--   * security invoker: RLS applies, so only signed-in superadmin and admin can find and change a row.
--   * Target status must be one of the six funnel statuses. The current status is read with FOR UPDATE, so
--     two clicks cannot race. Read-only statuses (do_not_contact, duplicate, previously_contacted, archived)
--     are refused here too, not only in the web app.
--   * The activity row is kind 'status_change' with created_by = auth.uid() (matches the Phase 1 policy).
--   * Nothing is deleted. No new status is created: 'new' is shown as 'Discovered' in the funnel.

begin;

create or replace function public.lh_change_prospect_stage(
  p_prospect_id bigint,
  p_target_status text,
  p_note text
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_current text;
begin
  if p_target_status not in ('new', 'shortlisted', 'contacted', 'replied', 'won', 'lost') then
    raise exception 'unknown target status: %', p_target_status using errcode = '22023';
  end if;

  select status into v_current
    from public.prospects
   where id = p_prospect_id
     for update;
  if not found then
    raise exception 'prospect not found' using errcode = 'P0002';
  end if;

  if v_current not in ('new', 'shortlisted', 'contacted', 'replied', 'won', 'lost') then
    raise exception 'prospect is read-only in status %', v_current using errcode = '42501';
  end if;

  if v_current = p_target_status then
    raise exception 'already at this stage' using errcode = '22023';
  end if;

  update public.prospects
     set status = p_target_status
   where id = p_prospect_id;

  insert into public.prospect_activities (prospect_id, kind, note, created_by)
  values (p_prospect_id, 'status_change', left(coalesce(p_note, ''), 500), auth.uid());
end $$;

revoke execute on function public.lh_change_prospect_stage(bigint, text, text) from public, anon, service_role;
grant execute on function public.lh_change_prospect_stage(bigint, text, text) to authenticated;

commit;
