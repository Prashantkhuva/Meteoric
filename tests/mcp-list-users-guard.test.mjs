// Static checks for the list_users_with_roles superadmin guard migration (applied per owner approval).
// The live behaviour is verified against the test project with an impersonated JWT; see the PR test plan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const UP = "supabase/proposed/mcp/02_list_users_superadmin_only.sql";
const DOWN = "supabase/proposed/mcp/02_list_users_superadmin_only_rollback.sql";
const COLUMNS = [
  "user_id",
  "email",
  "full_name",
  "role",
  "can_manage_users",
  "can_send_emails",
  "onboarding_completed",
  "created_at",
];

test("migration and rollback files exist", () => {
  assert.ok(existsSync(UP), `${UP} missing`);
  assert.ok(existsSync(DOWN), `${DOWN} missing`);
});

test("migration guards the function with the same superadmin check as set_user_role", () => {
  const sql = readFileSync(UP, "utf8");
  assert.match(
    sql,
    /create or replace function public\.list_users_with_roles\(\)/i,
  );
  // Columns must be qualified: user_id and role are also OUT parameters, so bare names are ambiguous in plpgsql.
  assert.match(sql, /where ur\.user_id = auth\.uid\(\) and ur\.role = 'superadmin'/i);
  assert.equal(/where user_id = auth\.uid\(\)/i.test(sql), false);
  assert.match(sql, /raise exception/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /begin;[\s\S]*commit;/i);
});

test("migration keeps the same return columns in the same order", () => {
  const sql = readFileSync(UP, "utf8");
  const ret = sql.match(/returns table\(([^)]*)\)/i);
  assert.ok(ret, "returns table(...) present");
  const names = ret[1].split(",").map((c) => c.trim().split(/\s+/)[0]);
  assert.deepEqual(names, COLUMNS);
});

test("rollback restores the original body without the guard", () => {
  const sql = readFileSync(DOWN, "utf8");
  assert.match(
    sql,
    /create or replace function public\.list_users_with_roles\(\)/i,
  );
  assert.equal(/raise exception/i.test(sql), false);
  assert.match(sql, /language sql/i);
});
