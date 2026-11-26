-- Lead activity log (manual outcomes: calls and WhatsApp follow-ups, recorded by hand).
-- Append-only. Written only through public.log_lead_activity(), which saves the activity and the
-- follow-up change in ONE transaction. Notes are plain text and are never sent to the Notion endpoint.

begin;

create table if not exists public.lead_activities (
  id                   bigint generated always as identity primary key,
  lead_id              bigint not null references public.leads(id) on delete restrict,
  outcome              text   not null
                       check (outcome in ('contacted', 'no_answer', 'interested', 'not_interested', 'other')),
  note                 text   check (note is null or char_length(note) <= 500),
  previous_follow_up_at date,
  new_follow_up_at     date,
  created_at           timestamptz not null default now(),
  created_by           uuid
);

create index if not exists lead_activities_lead_idx on public.lead_activities (lead_id, created_at desc);

alter table public.lead_activities enable row level security;

-- No anonymous access at all. Signed-in users may only read (staff roles); no direct writes.
revoke all on public.lead_activities from anon, authenticated;
grant select on public.lead_activities to authenticated;

drop policy if exists "staff read lead activities" on public.lead_activities;
create policy "staff read lead activities" on public.lead_activities
  for select to authenticated
  using (exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role in ('superadmin', 'admin', 'speaker')
  ));

-- The only write path. SECURITY DEFINER with a fixed search_path; the role check is INSIDE the function,
-- so it does not depend on the table's RLS or on any other policy.
create or replace function public.log_lead_activity(
  p_lead_id          bigint,
  p_outcome          text,
  p_note             text,
  p_next_follow_up   date,
  p_clear_follow_up  boolean default false,
  p_expected_follow_up date default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role    text;
  v_current date;
  v_note    text := nullif(btrim(p_note), '');
  v_id      bigint;
  v_new     date;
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

  if p_clear_follow_up and p_next_follow_up is not null then
    raise exception 'choose a new date or clear the follow-up, not both' using errcode = '22023';
  end if;

  -- Lock the lead row: the read of the current follow-up date and the write below are one unit.
  select l.follow_up_at into v_current from public.leads l where l.id = p_lead_id for update;
  if not found then
    raise exception 'lead not found' using errcode = 'P0002';
  end if;

  -- Optimistic check: refuse if the follow-up changed since the user loaded the form.
  if p_expected_follow_up is not null and p_expected_follow_up is distinct from v_current then
    raise exception 'follow-up changed by someone else; reload and try again' using errcode = 'P0001';
  end if;

  -- Explicit behaviour: no new date and no clear means the existing follow-up is KEPT.
  v_new := case
    when p_clear_follow_up then null
    when p_next_follow_up is not null then p_next_follow_up
    else v_current
  end;

  insert into public.lead_activities (lead_id, outcome, note, previous_follow_up_at, new_follow_up_at, created_by)
  values (p_lead_id, p_outcome, v_note, v_current, v_new, auth.uid())
  returning id into v_id;

  if p_clear_follow_up then
    update public.leads set follow_up_at = null, follow_up_time = null, follow_up_status = null
     where id = p_lead_id;
  elsif p_next_follow_up is not null then
    update public.leads set follow_up_at = p_next_follow_up, follow_up_status = 'pending'
     where id = p_lead_id;
  end if;

  return json_build_object('activity_id', v_id, 'follow_up_at', v_new);
end
$$;

revoke execute on function public.log_lead_activity(bigint, text, text, date, boolean, date) from public, anon;
grant execute on function public.log_lead_activity(bigint, text, text, date, boolean, date) to authenticated;

commit;
