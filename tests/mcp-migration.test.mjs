import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (sql) => sql.replace(/\r/g, "").replace(/--.*$/gm, ""); // ignore CR and comments
const up = code(read("supabase/proposed/mcp/01_mcp_audit_and_confirm.sql"));
const down = code(read("supabase/proposed/mcp/01_mcp_audit_and_confirm_rollback.sql"));

const TABLES = ["mcp_audit_log", "mcp_confirm_tokens"];

// The body of one create table statement, so column checks cannot match the other table.
const block = (t) => {
  const m = up.match(new RegExp(`create table public\\.${t} \\(([\\s\\S]*?)\\n\\);`));
  assert.ok(m, `create table public.${t} not found`);
  return m[1];
};
const column = (body, name) => {
  const line = body.split("\n").find((l) => new RegExp(`^\\s*${name}\\s`).test(l));
  assert.ok(line, `column ${name} not found`);
  return line.trim();
};

test("migration enables RLS and revokes anon/authenticated", () => {
  assert.match(up, /^\s*begin;/m);
  assert.match(up, /^\s*commit;/m);
  for (const t of TABLES) {
    assert.match(up, new RegExp(`create table public\\.${t}\\b`));
    assert.match(up, new RegExp(`alter table public\\.${t} enable row level security;`));
    assert.match(up, new RegExp(`revoke all on table public\\.${t} from [^;]*\\banon, authenticated\\b[^;]*;`));
  }
  assert.match(up, /revoke all on sequence public\.mcp_audit_log_id_seq from public, anon, authenticated;/);
  assert.doesNotMatch(up, /create policy/i, "server-side only: no policies");
  assert.doesNotMatch(up, /\bgrant\b/i, "no grants to client roles");
});

test("audit log columns and check constraints match the brief", () => {
  const body = block("mcp_audit_log");
  assert.match(column(body, "id"), /^id bigint generated always as identity primary key,$/);
  assert.match(column(body, "created_at"), /^created_at timestamptz not null default now\(\),$/);
  assert.match(column(body, "tier"), /^tier text check \(tier in \('read', 'change', 'confirm'\)\),$/);
  assert.match(
    column(body, "outcome"),
    /^outcome text not null check \(outcome in \('ok', 'error', 'rejected', 'confirm_issued', 'confirm_used'\)\),$/,
  );
  for (const [name, type] of [
    ["user_id", "uuid"],
    ["client_id", "text"],
    ["tool", "text"],
    ["args_redacted", "jsonb"],
    ["duration_ms", "int"],
  ]) {
    assert.match(column(body, name), new RegExp(`^${name} ${type}\\b`));
  }
  // Rejected requests (before auth or tool lookup) still get a row.
  for (const name of ["user_id", "tier"]) {
    assert.doesNotMatch(column(body, name), /not null/, `${name} must be nullable`);
  }
});

test("confirm tokens keyed by hash, bound to user + tool + args, expiring", () => {
  const body = block("mcp_confirm_tokens");
  assert.match(column(body, "token_hash"), /^token_hash text primary key,$/);
  for (const [name, type] of [
    ["user_id", "uuid"],
    ["tool", "text"],
    ["args_hash", "text"],
    ["expires_at", "timestamptz"],
  ]) {
    assert.match(column(body, name), new RegExp(`^${name} ${type} not null,$`));
  }
  assert.match(column(body, "used_at"), /^used_at timestamptz,$/);
  assert.match(column(body, "created_at"), /^created_at timestamptz not null default now\(\)$/);
});

test("rollback drops both tables in one transaction", () => {
  assert.match(down, /^\s*begin;/m);
  assert.match(down, /^\s*commit;/m);
  for (const t of TABLES) {
    assert.match(down, new RegExp(`drop table if exists public\\.${t};`));
  }
});
