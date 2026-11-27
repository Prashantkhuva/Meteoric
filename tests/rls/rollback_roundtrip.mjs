// Round-trip tests for the snapshot rollback.
//   cd tests/rls && node rollback_roundtrip.mjs
// Check 1: pre-containment snapshot -> containment -> rollback built from that snapshot -> must equal the snapshot.
// Check 2: contained snapshot -> insecure break -> rollback built from the contained snapshot -> must equal it.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve("../..");
const migDir = path.join(root, "supabase/migrations");
const verifyDir = path.join(root, "supabase/verify");
const norm = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean).sort();
const diff = (a, b) => {
  const bs = new Set(b);
  return a.filter((l) => !bs.has(l));
};

const db = new PGlite();
await db.exec(fs.readFileSync("stubs.sql", "utf8"));

// Pre-containment state = production today: every migration before 2026-11-21.
const files = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
for (const f of files.filter((x) => x < "20261121")) await db.exec(fs.readFileSync(path.join(migDir, f), "utf8"));

const snapshotSql = fs.readFileSync(path.join(verifyDir, "snapshot_for_rollback.sql"), "utf8").replace(/^--.*$/gm, "").trim().replace(/;\s*$/, "") + ";";
const snapshot = async () => (await db.query(snapshotSql)).rows[0].snapshot_sql || "";
const template = fs.readFileSync(path.join(verifyDir, "rollback_from_snapshot.sql"), "utf8");
const restoreFrom = (snap) => template.replace("-- PASTE-SNAPSHOT-HERE", snap);

// ---- Check 1: pre-containment -> containment -> rollback
const before = await snapshot();
assert.ok(before.length > 0, "snapshot empty");
const containment = [
  "20261122000002_containment_public_access.sql",
  "20261122000003_containment_grants_fix.sql",
  "20261122000004_restore_authenticated_policies.sql",
  "20261122000005_authenticated_grants.sql",
  "20261122000006_service_role_grants.sql",
  "20261122000007_reviews_insert_and_public_view.sql",
  "20261122000011_containment_remove_user_roles_write_policies.sql",
  "20261122000013_anon_no_reviews_table.sql",
];
for (const f of containment) await db.exec(fs.readFileSync(path.join(migDir, f), "utf8"));
const contained = await snapshot();
assert.notEqual(contained, before, "containment changed nothing");

await db.exec(restoreFrom(before));
const after1 = await snapshot();
const m1 = diff(norm(before), norm(after1));
const e1 = diff(norm(after1), norm(before));
console.log(`check 1 (pre-containment -> containment -> rollback): statements ${norm(before).length} -> ${norm(after1).length}, missing ${m1.length}, extra ${e1.length}`);
if (m1.length) console.log(m1.slice(0, 8).join("\n"));
if (e1.length) console.log(e1.slice(0, 8).join("\n"));
const ok1 = m1.length === 0 && e1.length === 0;

// ---- Check 2: contained -> break (insecure rollback) -> restore from the contained snapshot
await db.exec(restoreFrom(before)); // ensure a clean pre-state first (no-op if already equal)
for (const f of containment) await db.exec(fs.readFileSync(path.join(migDir, f), "utf8"));
const contained2 = await snapshot();
await db.exec(fs.readFileSync(path.join(verifyDir, "rollback_20261122000002_containment.sql"), "utf8"));
const broken = await snapshot();
assert.notEqual(broken, contained2, "break changed nothing");
await db.exec(restoreFrom(contained2));
const restored = await snapshot();
const m2 = diff(norm(contained2), norm(restored));
const e2 = diff(norm(restored), norm(contained2));
console.log(`check 2 (contained -> break -> restore): missing ${m2.length}, extra ${e2.length}`);
if (m2.length) console.log(m2.slice(0, 8).join("\n"));
if (e2.length) console.log(e2.slice(0, 8).join("\n"));
const ok2 = m2.length === 0 && e2.length === 0;

console.log(ok1 ? "CHECK 1: EXACT MATCH" : "CHECK 1: MISMATCH");
console.log(ok2 ? "CHECK 2: EXACT MATCH" : "CHECK 2: MISMATCH");
process.exitCode = ok1 && ok2 ? 0 : 1;
