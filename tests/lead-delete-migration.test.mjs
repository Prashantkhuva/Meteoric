import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (sql) => sql.replace(/--.*$/gm, "");
const up = code(
  read("supabase/migrations/20261207000001_delete_lead_cascade_rpc.sql"),
);
const down = code(
  read("supabase/proposed/lead-delete/01_delete_lead_cascade_rpc_rollback.sql"),
);

test("function runs in one transaction with the three link statements, then deletes the lead", () => {
  assert.match(up, /^\s*begin;/m);
  assert.match(up, /^\s*commit;/m);
  assert.match(
    up,
    /create or replace function public\.delete_lead_with_links\(p_lead_id bigint\)/,
  );
  assert.match(up, /returns integer/);
  const a = up.indexOf(
    "delete from public.lead_activities where lead_id = p_lead_id",
  );
  const b = up.indexOf(
    "update public.sent_emails set lead_id = null where lead_id = p_lead_id",
  );
  const c = up.indexOf(
    "update public.proposals set lead_id = null where lead_id = p_lead_id",
  );
  const d = up.indexOf("delete from public.leads where id = p_lead_id");
  assert.ok(a > 0 && b > a && c > b && d > c, "links first, lead last");
  assert.match(up, /get diagnostics v_deleted = row_count/);
});

test("definer function checks the caller's role inside and pins search_path", () => {
  // Invoker cannot work: authenticated has SELECT only on lead_activities (append-only).
  assert.match(up, /security definer/);
  assert.match(up, /set search_path = public/);
  assert.match(up, /ur\.user_id = auth\.uid\(\)/);
  assert.match(up, /v_role not in \('superadmin', 'admin'\)/);
  assert.match(up, /errcode = '42501'/);
});

test("execute is granted to authenticated only", () => {
  assert.match(
    up,
    /revoke execute on function public\.delete_lead_with_links\(bigint\) from public, anon;/,
  );
  assert.match(
    up,
    /grant execute on function public\.delete_lead_with_links\(bigint\) to authenticated;/,
  );
  assert.doesNotMatch(up, /grant[^;]*\banon\b/i);
});

test("rollback drops the function in a transaction", () => {
  assert.match(down, /^\s*begin;/m);
  assert.match(down, /^\s*commit;/m);
  assert.match(
    down,
    /drop function if exists public\.delete_lead_with_links\(bigint\);/,
  );
});
