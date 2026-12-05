-- PROPOSED (not in supabase/migrations on purpose). Admin MCP server: audit log and confirm tokens, file 1.
-- Reverse: 01_mcp_audit_and_confirm_rollback.sql. Apply to the test project first; production only with approval.
--
-- Why: every MCP tool call is recorded (who, which OAuth client, which tool, redacted args, outcome), and
-- Confirm-tier tools need single-use tokens bound to user + tool + hash of the exact arguments, valid 10 minutes.
-- Both tables are written and read only server-side with the service role, which bypasses RLS.
-- RLS on with no policies, and all grants revoked, so anon and authenticated (PostgREST) see nothing.

begin;

-- 1. Audit log. user_id and tier are nullable: a request rejected before auth or tool lookup still gets a row.
create table public.mcp_audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid,
  client_id text,
  tool text,
  tier text check (tier in ('read', 'change', 'confirm')),
  args_redacted jsonb,
  outcome text not null check (outcome in ('ok', 'error', 'rejected', 'confirm_issued', 'confirm_used')),
  duration_ms int
);

-- audit_recent reads one user's latest rows.
create index mcp_audit_log_user_created_idx on public.mcp_audit_log (user_id, created_at desc);

alter table public.mcp_audit_log enable row level security;
revoke all on table public.mcp_audit_log from public, anon, authenticated;
revoke all on sequence public.mcp_audit_log_id_seq from public, anon, authenticated;

-- 2. Confirm tokens. Only the hash of the token is stored. used_at set once = single use.
create table public.mcp_confirm_tokens (
  token_hash text primary key,
  user_id uuid not null,
  tool text not null,
  args_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- Cleanup deletes expired tokens.
create index mcp_confirm_tokens_expires_idx on public.mcp_confirm_tokens (expires_at);

alter table public.mcp_confirm_tokens enable row level security;
revoke all on table public.mcp_confirm_tokens from public, anon, authenticated;

commit;
