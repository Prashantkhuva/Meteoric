-- Contract signing (additive). Rollback: supabase/verify/rollback_contract_signing.sql
-- Anonymous users get no access. The public signing routes use the service role after checking the link token.

create table if not exists public.contracts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id bigint not null references public.projects(id) on delete restrict,
  client_id bigint references public.clients(id) on delete set null,
  version integer not null default 1,
  status text not null default 'sent'
    check (status in ('sent', 'viewed', 'signed', 'completed', 'declined', 'voided')),
  title text not null,
  signer_name text,
  signer_email text not null,
  pdf_path text not null,
  pdf_sha256 text not null,
  signed_pdf_path text,
  signed_pdf_sha256 text,
  token_hash text not null unique,
  expires_at timestamptz not null,
  consent_text text,
  signed_at timestamptz,
  created_by uuid default auth.uid(),
  unique (project_id, version)
);

create table if not exists public.contract_events (
  id bigint generated always as identity primary key,
  contract_id bigint not null references public.contracts(id) on delete cascade,
  event text not null,
  at timestamptz not null default now(),
  ip text,
  user_agent text
);
create index if not exists contract_events_contract_idx on public.contract_events (contract_id, at);

create table if not exists public.contract_otps (
  contract_id bigint primary key references public.contracts(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  sends integer not null default 1,
  sent_at timestamptz not null default now()
);

alter table public.contracts enable row level security;
alter table public.contract_events enable row level security;
alter table public.contract_otps enable row level security;

revoke all on public.contracts, public.contract_events, public.contract_otps from anon;
-- One-time codes are service-role only.
revoke all on public.contract_otps from authenticated;

create policy contracts_select on public.contracts for select to authenticated
  using (public.app_has_permission('view'));
create policy contracts_insert on public.contracts for insert to authenticated
  with check (public.app_has_permission('write'));
create policy contracts_update on public.contracts for update to authenticated
  using (public.app_has_permission('write')) with check (public.app_has_permission('write'));

-- Events are an audit trail: staff can read and append, never change or delete.
create policy contract_events_select on public.contract_events for select to authenticated
  using (public.app_has_permission('view'));
create policy contract_events_insert on public.contract_events for insert to authenticated
  with check (public.app_has_permission('write'));

-- Checks a code and counts the attempt in one locked step. True once, then the code is gone.
create or replace function public.check_contract_otp(p_contract bigint, p_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  otp public.contract_otps%rowtype;
begin
  select * into otp from public.contract_otps where contract_id = p_contract for update;
  if not found or otp.expires_at < now() or otp.attempts >= 5 then
    return false;
  end if;
  if otp.code_hash <> p_hash then
    update public.contract_otps set attempts = attempts + 1 where contract_id = p_contract;
    return false;
  end if;
  update public.contract_otps set expires_at = now() - interval '1 second' where contract_id = p_contract;
  return true;
end;
$$;
revoke all on function public.check_contract_otp(bigint, text) from public, anon, authenticated;
grant execute on function public.check_contract_otp(bigint, text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contracts', 'contracts', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;
