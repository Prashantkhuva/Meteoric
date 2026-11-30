import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { repoRoot, proposedDir } from "./harness.mjs";

// The six Lead Hunter files in supabase/migrations/ must stay byte-for-byte equal to the proposed sources.
const COPIES = [
  ["01_normalization.sql", "20261130001601_lh_01_normalization.sql"],
  ["02_core_tables.sql", "20261130001628_lh_02_core_tables.sql"],
  ["03_do_not_contact.sql", "20261130001712_lh_03_do_not_contact.sql"],
  ["04_worker_role.sql", "20261130001727_lh_04_worker_role.sql"],
  [
    "seed/legacy_contacted_prospects.sql",
    "20261130001738_lh_seed_legacy_contacted_prospects.sql",
  ],
  [
    "05_harden_public_function_execute.sql",
    "20261130011454_lh_05_harden_public_function_execute.sql",
  ],
];
const migDir = path.join(repoRoot, "supabase/migrations");

for (const [source, copy] of COPIES) {
  test(`${copy} is byte-for-byte the proposed ${source}`, () => {
    const a = fs.readFileSync(path.join(proposedDir, source));
    const b = fs.readFileSync(path.join(migDir, copy));
    assert.ok(a.equals(b), `${copy} differs from ${source}`);
  });
}
