import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setup, repoRoot } from "./harness.mjs";

const VERIFY = path.join(
  repoRoot,
  "supabase/verify/03_lead_hunter_readonly.sql",
);
const RUNBOOK = path.join(repoRoot, "docs/lead-hunter-phase-1-runbook.md");
const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
  "05_harden_public_function_execute.sql",
  "seed/legacy_contacted_prospects.sql",
];

test("verify_sql_contains_no_write_or_ddl_keywords", () => {
  const sql = fs.readFileSync(VERIFY, "utf8");
  assert.doesNotMatch(
    sql,
    /\b(insert|update|delete|create|alter|drop|grant|revoke|truncate|execute|call|do)\b/i,
  );
});

test("verify_sql_runs_in_a_read_only_transaction_and_changes_nothing", async () => {
  const h = await setup(FILES);
  const sql = fs.readFileSync(VERIFY, "utf8");
  const count = async () =>
    (
      await h.db.query(
        `select (select count(*) from public.prospects)::int p, (select count(*) from public.prospect_activities)::int a, (select count(*) from public.do_not_contact)::int d`,
      )
    ).rows[0];
  const before = await count();
  await h.db.exec("begin read only");
  try {
    const results = await h.db.exec(sql);
    assert.ok(results.length >= 8, "at least eight verification queries ran");
    const shared = new Set(
      results
        .flatMap((r) => r.rows)
        .map((r) => r.sig)
        .filter((s) => s && /get_(invoice|proposal)_with/.test(s)),
    );
    assert.equal(shared.size, 2, "both share-link functions are reported");
  } finally {
    await h.db.exec("rollback");
  }
  assert.deepEqual(await count(), before);
});

test("runbook_states_the_gates", () => {
  const md = fs.readFileSync(RUNBOOK, "utf8");
  for (const needle of [
    "lead-hunter-test",
    "PGlite",
    "05_harden_public_function_execute.sql",
    "05_rollback_harden_public_function_execute.sql",
    "share link",
    "meteoric-staging",
    "For Phase 3: before Send",
    "Keep Send disabled",
    "shortlisted",
    "separate",
  ]) {
    assert.ok(md.includes(needle), `runbook mentions ${needle}`);
  }
});
