import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (sql) => sql.replace(/--.*$/gm, ""); // ignore comments
const up = code(read("supabase/proposed/mcp/01_mcp_audit_and_confirm.sql"));
const down = code(read("supabase/proposed/mcp/01_mcp_audit_and_confirm_rollback.sql"));

const TABLES = ["mcp_audit_log", "mcp_confirm_tokens"];

test("migration enables RLS and revokes anon/authenticated", () => {
  assert.match(up, /^\s*begin;/m);
  assert.match(up, /^\s*commit;/m);
  for (const t of TABLES) {
    assert.match(up, new RegExp(`create table public\\.${t}\\b`));
    assert.match(up, new RegExp(`alter table public\\.${t} enable row level security;`));
    assert.match(up, new RegExp(`revoke all on table public\\.${t} from [^;]*\\banon, authenticated\\b[^;]*;`));
  }
  assert.doesNotMatch(up, /create policy/i, "server-side only: no policies");
  assert.doesNotMatch(up, /\bgrant\b/i, "no grants to client roles");
});

test("audit log columns and check constraints match the brief", () => {
  assert.match(up, /id bigint generated always as identity primary key/);
  assert.match(up, /tier text check \(tier in \('read', 'change', 'confirm'\)\)/);
  assert.match(
    up,
    /outcome text not null check \(outcome in \('ok', 'error', 'rejected', 'confirm_issued', 'confirm_used'\)\)/,
  );
  for (const col of ["user_id uuid", "client_id text", "tool text", "args_redacted jsonb", "duration_ms int"]) {
    assert.match(up, new RegExp(col));
  }
  assert.match(up, /created_at timestamptz not null default now\(\)/);
});

test("confirm tokens keyed by hash, bound to user + tool + args, expiring", () => {
  assert.match(up, /token_hash text primary key/);
  for (const col of ["user_id uuid not null", "tool text not null", "args_hash text not null", "expires_at timestamptz not null", "used_at timestamptz"]) {
    assert.match(up, new RegExp(col));
  }
});

test("rollback drops both tables in one transaction", () => {
  assert.match(down, /^\s*begin;/m);
  assert.match(down, /^\s*commit;/m);
  for (const t of TABLES) {
    assert.match(down, new RegExp(`drop table if exists public\\.${t};`));
  }
});
