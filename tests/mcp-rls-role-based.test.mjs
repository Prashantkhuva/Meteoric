import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const dir = "supabase/proposed/rls-role-based/";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (sql) => sql.replace(/--.*$/gm, "");
const upPath = `${dir}02_leads_and_remaining.sql`;
const downPath = `${dir}02_leads_and_remaining_rollback.sql`;

test("02 migration and rollback files exist", () => {
  for (const p of [upPath, downPath])
    assert.ok(existsSync(new URL(`../${p}`, import.meta.url)), p);
});

const up = code(read(upPath));
const down = code(read(downPath));

test("migration uses view for select, write for changes, and no broad policy", () => {
  assert.match(up, /^\s*begin;/m);
  assert.match(up, /^\s*commit;/m);
  assert.ok(up.includes("app_has_permission('view')"));
  assert.ok(up.includes("app_has_permission('write')"));
  assert.doesNotMatch(up, /auth\.role\(\)\s*=\s*'authenticated'/);
  assert.doesNotMatch(up, /to (anon|public)\b/i);
  assert.doesNotMatch(
    up,
    /create or replace function/i,
    "01 owns the function",
  );
});

test("every new policy is for authenticated and pairs select=view, others=write", () => {
  const policies = [
    ...up.matchAll(
      /create policy "([^"]+)" on public\.(\w+)\s+for (\w+) to authenticated\s+(using|with check) /g,
    ),
  ];
  assert.equal(policies.length, 10);
  const selects = up.match(
    /for select to authenticated using \(\(select public\.app_has_permission\('view'\)\)\)/g,
  );
  assert.equal(selects.length, 3, "leads, reviews, sent_emails");
  const writes = up.match(/app_has_permission\('write'\)/g);
  // leads 2x(update 2 + delete 1) = 3, reviews 3, sent_emails insert 1 + update 2 + delete 1 = 4
  assert.equal(writes.length, 10);
});

test("each broad policy it replaces is dropped, insert on leads is left alone", () => {
  for (const [name, table] of [
    ["Authenticated users can view leads", "leads"],
    ["Authenticated users can update leads", "leads"],
    ["Authenticated users can delete leads", "leads"],
    ["Authenticated users can view all reviews", "reviews"],
    ["Authenticated users can update reviews", "reviews"],
    ["Authenticated users can delete reviews", "reviews"],
    ["Authenticated can manage sent_emails", "sent_emails"],
  ])
    assert.ok(
      up.includes(`drop policy if exists "${name}" on public.${table};`),
      name,
    );
  assert.doesNotMatch(up, /staff insert leads/);
  assert.doesNotMatch(up, /on public\.leads\s+for insert/);
});

test("rollback restores the broad policies and removes the role-based ones", () => {
  assert.match(down, /^\s*begin;/m);
  assert.match(down, /^\s*commit;/m);
  assert.ok(down.includes("auth.role() = 'authenticated'"));
  assert.doesNotMatch(down, /app_has_permission/);
  assert.doesNotMatch(down, /drop function/i, "01 owns the function");
  for (const t of ["leads", "reviews", "sent_emails"])
    assert.ok(down.includes(`public.${t}`), t);
  for (const n of [
    "Authenticated users can view leads",
    "Authenticated users can update leads",
    "Authenticated users can delete leads",
    "Authenticated users can view all reviews",
    "Authenticated users can update reviews",
    "Authenticated users can delete reviews",
  ])
    assert.match(
      down,
      new RegExp(
        `create policy "${n}" on public\\.\\w+ for \\w+ to authenticated using \\(auth\\.role\\(\\) = 'authenticated'\\)`,
      ),
    );
  assert.match(
    down,
    /create policy "Authenticated can manage sent_emails" on public\.sent_emails for all to authenticated using \(auth\.role\(\) = 'authenticated'\)/,
  );
  for (const n of up.matchAll(/create policy "(Staff[^"]+)"/g))
    assert.ok(down.includes(`drop policy if exists "${n[1]}"`), n[1]);
});
