import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const up = read("supabase/proposed/rls-role-based/01_role_based_policies.sql");
const down = read("supabase/proposed/rls-role-based/01_role_based_policies_rollback.sql");
const perms = read("src/lib/admin-permissions.ts");

const TABLES = ["clients", "proposals", "invoices", "projects", "bank_accounts"];
const code = (sql) => sql.replace(/--.*$/gm, ""); // ignore comments

test("migration is one transaction and replaces the broad policies on all five tables", () => {
  const sql = code(up);
  assert.match(sql, /^\s*begin;/m);
  assert.match(sql, /^\s*commit;/m);
  assert.match(sql, new RegExp(`array\\[${TABLES.map((t) => `'${t}'`).join(",\\s*")}\\]`));
  for (const verb of ["view", "insert", "update", "delete"]) {
    assert.match(sql, new RegExp(`drop policy if exists %I on public\\.%I', 'Authenticated users can ${verb} '`));
  }
  // No policy in the new state may grant on "signed in" alone.
  assert.doesNotMatch(sql, /auth\.role\(\)\s*=\s*''authenticated''/);
});

test("reads need view, every write needs write, update checks both sides", () => {
  const sql = code(up);
  assert.match(sql, /for select to authenticated using \(\(select public\.app_has_permission\(''view''\)\)\)/);
  assert.match(sql, /for insert to authenticated with check \(\(select public\.app_has_permission\(''write''\)\)\)/);
  assert.match(
    sql,
    /for update to authenticated using \(\(select public\.app_has_permission\(''write''\)\)\) with check \(\(select public\.app_has_permission\(''write''\)\)\)/,
  );
  assert.match(sql, /for delete to authenticated using \(\(select public\.app_has_permission\(''write''\)\)\)/);
  assert.doesNotMatch(sql, /to (anon|public)\b/i, "no policy for anon/public");
});

test("permission function is hardened and fails closed", () => {
  const sql = code(up);
  assert.match(sql, /create or replace function public\.app_has_permission\(perm text\)/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /when auth\.uid\(\) is null then false/);
  assert.match(sql, /else false/);
  assert.match(sql, /\), false\)/, "no user_roles row -> false");
  assert.match(sql, /revoke execute on function public\.app_has_permission\(text\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.app_has_permission\(text\) to authenticated;/);
});

test("function mirrors assertCan's rules in admin-permissions.ts", () => {
  const sql = code(up);
  // Superadmin comes from user_roles only: no email shortcut in the database.
  const email = perms.match(/SUPERADMIN_EMAIL = "([^"]+)"/)[1];
  assert.ok(!sql.includes(email), "no hardcoded email in the migration");
  assert.doesNotMatch(sql, /auth\.jwt\(\)/);
  assert.match(sql, /when ur\.role = 'superadmin' then true/);
  // ROLE_DEFAULTS: admin writes, speaker does not; view honours can_view_all_data !== false.
  assert.match(perms, /admin: \{ view: true, write: true/);
  assert.match(perms, /speaker: \{ view: true, write: false/);
  assert.match(perms, /view: roleRow \? roleRow\.can_view_all_data !== false : base\.view/);
  // NULL role must fail closed: "NULL not in (...)" is NULL, so it needs its own test.
  assert.match(sql, /when ur\.role is null or ur\.role not in \('admin', 'speaker'\) then false/);
  assert.match(sql, /when perm = 'view' then ur\.can_view_all_data is distinct from false/);
  assert.match(sql, /when perm = 'write' then ur\.role = 'admin'/);
});

test("rollback restores the original policies and drops the function", () => {
  const sql = code(down);
  assert.match(sql, /^\s*begin;/m);
  assert.match(sql, /^\s*commit;/m);
  for (const verb of ["view", "insert", "update", "delete"]) {
    assert.match(sql, new RegExp(`'Authenticated users can ${verb} ' \\|\\| t`));
  }
  assert.match(sql, /drop function if exists public\.app_has_permission\(text\);/);
  for (const name of ["Staff with view can read", "Staff with write can insert", "Staff with write can update", "Staff with write can delete"]) {
    assert.match(sql, new RegExp(`drop policy if exists %I on public\\.%I', '${name} ' \\|\\| t`));
  }
});
