-- Lead activity log, v2 (applies after 20261123000001).
--  * History is readable by admin and superadmin ONLY (speakers and no-role users are denied).
--  * Follow-up rules, made explicit:
--      keep (no date, no clear)  -> date, time and status unchanged
--      new date                  -> date set; status 'rescheduled' if a date existed before, else 'pending';
--                                   time set only when a new time is given, otherwise unchanged
--      clear                     -> date, time and status set to null
--  * Activity rows also record the previous and new time.

begin;

alter table public.lead_activities
  add column if not exists previous_follow_up_time text,
  add column if not exists new_follow_up_time text;

-- Speaker read access is removed for now. Only admin and superadmin may read the history.
drop policy if exists "staff read lead activities" on public.lead_activities;
drop policy if exists "admin read lead activities" on public.lead_activities;
create policy "admin read lead activities" on public.lead_activities
  for select to authenticated
  using (exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin')
  ));

drop function if exists public.log_lead_activity(bigint, text, text, date, boolean, date);

create or replace function public.log_lead_activity(
  p_lead_id            bigint,
  p_outcome            text,
  p_note               text,
  p_next_follow_up     date,
  p_clear_follow_up    boolean default false,
  p_expected_follow_up date default null,
  p_next_follow_up_time text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role     text;
  v_cur_date date;
  v_cur_time text;
  v_cur_stat text;
  v_note     text := nullif(btrim(p_note), '');
  v_id       bigint;
  v_new_date date;
  v_new_time text;
  v_new_stat text;
begin
  select ur.role into v_role from public.user_roles ur where ur.user_id = auth.uid();
  if v_role is null or v_role not in ('superadmin', 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_outcome is null or p_outcome not in ('contacted', 'no_answer', 'interested', 'not_interested', 'other') then
    raise exception 'invalid outcome' using errcode = '22023';
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'note too long' using errcode = '22001';
  end if;

  if p_clear_follow_up and (p_next_follow_up is not null or p_next_follow_up_time is not null) then
    raise exception 'choose a new date or clear the follow-up, not both' using errcode = '22023';
  end if;

  if p_next_follow_up_time is not null and p_next_follow_up_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'invalid time' using errcode = '22023';
  end if;

  if p_next_follow_up_time is not null and p_next_follow_up is null then
    raise exception 'a time needs a date' using errcode = '22023';
  end if;

  -- Lock the lead: reading the current follow-up and writing it are one unit.
  select l.follow_up_at, l.follow_up_time, l.follow_up_status
    into v_cur_date, v_cur_time, v_cur_stat
    from public.leads l where l.id = p_lead_id for update;
  if not found then
    raise exception 'lead not found' using errcode = 'P0002';
  end if;

  if p_expected_follow_up is not null and p_expected_follow_up is distinct from v_cur_date then
    raise exception 'follow-up changed by someone else; reload and try again' using errcode = 'P0001';
  end if;

  if p_clear_follow_up then
    v_new_date := null; v_new_time := null; v_new_stat := null;
  elsif p_next_follow_up is not null then
    v_new_date := p_next_follow_up;
    v_new_time := coalesce(p_next_follow_up_time, v_cur_time);
    v_new_stat := case when v_cur_date is null then 'pending' else 'rescheduled' end;
  else
    v_new_date := v_cur_date; v_new_time := v_cur_time; v_new_stat := v_cur_stat;
  end if;

  insert into public.lead_activities (
    lead_id, outcome, note,
    previous_follow_up_at, previous_follow_up_time,
    new_follow_up_at, new_follow_up_time,
    created_by)
  values (
    p_lead_id, p_outcome, v_note,
    v_cur_date, v_cur_time,
    v_new_date, v_new_time,
    auth.uid())
  returning id into v_id;

  if p_clear_follow_up or p_next_follow_up is not null then
    update public.leads
       set follow_up_at = v_new_date, follow_up_time = v_new_time, follow_up_status = v_new_stat
     where id = p_lead_id;
  end if;

  return json_build_object(
    'activity_id', v_id,
    'follow_up_at', v_new_date,
    'follow_up_time', v_new_time,
    'follow_up_status', v_new_stat);
end
$$;

revoke execute on function public.log_lead_activity(bigint, text, text, date, boolean, date, text) from public, anon;
grant execute on function public.log_lead_activity(bigint, text, text, date, boolean, date, text) to authenticated;

commit;
