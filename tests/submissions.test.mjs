import test from "node:test";
import assert from "node:assert/strict";
import { storeLead, storeReview } from "../src/lib/submissions.ts";

// Fake Supabase: rpc(name, args) -> {data, error}; from(table).insert([...]).select().single() -> {data, error}
const fake = ({ rpc, insert }) => ({
  rpc: async (name, args) => rpc(name, args),
  from: (table) => ({ insert: (rows) => ({ select: () => ({ single: async () => insert(table, rows) }) }) }),
});
const okApprox = async () => "ok";
const limitedApprox = async () => "email_limit";
const quiet = () => { const e = console.error; console.error = () => {}; return () => (console.error = e); };

test("atomic function ok -> stored, not degraded", async () => {
  const db = fake({ rpc: () => ({ data: { status: "ok", id: 7 }, error: null }), insert: () => { throw new Error("must not insert directly"); } });
  assert.deepEqual(await storeLead(db, { name: "A", email: "a@b.co" }, okApprox), { kind: "stored", id: 7, degraded: false });
});

test("atomic function says limited -> limited with retry seconds, nothing inserted", async () => {
  const db = fake({ rpc: () => ({ data: { status: "limited", retry_after_seconds: 1234 }, error: null }), insert: () => { throw new Error("no insert"); } });
  assert.deepEqual(await storeLead(db, { name: "A" }, okApprox), { kind: "limited", retryAfter: 1234 });
  assert.deepEqual(await storeReview(db, { email: "a@b.co" }, okApprox), { kind: "limited", retryAfter: 1234 });
});

test("function missing (migration not applied) -> degraded insert, enquiry NOT lost", async () => {
  const restore = quiet();
  const rows = [];
  const db = fake({ rpc: () => ({ data: null, error: { code: "PGRST202", message: "function not found" } }), insert: (_t, r) => { rows.push(...r); return { data: { id: 11 }, error: null }; } });
  const r = await storeLead(db, { name: "A", email: "a@b.co" }, okApprox);
  restore();
  assert.deepEqual(r, { kind: "stored", id: 11, degraded: true });
  assert.equal(rows[0].source, "website");
  assert.equal(rows[0].status, "inquiry");
});

test("degraded path still applies the approximate per-email limit", async () => {
  const restore = quiet();
  const db = fake({ rpc: () => ({ data: null, error: { message: "down" } }), insert: () => { throw new Error("no insert when limited"); } });
  const r = await storeLead(db, { name: "A", email: "a@b.co" }, limitedApprox);
  restore();
  assert.equal(r.kind, "limited");
});

test("function AND insert both fail -> failed (caller must not report success)", async () => {
  const restore = quiet();
  const db = fake({ rpc: () => ({ data: null, error: { message: "db down" } }), insert: () => ({ data: null, error: { code: "08006", message: "connection" } }) });
  assert.deepEqual(await storeLead(db, { name: "A", email: "a@b.co" }, okApprox), { kind: "failed" });
  assert.deepEqual(await storeReview(db, { name: "A", email: "a@b.co" }, okApprox), { kind: "failed" });
  restore();
});

test("unexpected function response is treated like an error, never as success", async () => {
  const restore = quiet();
  const db = fake({ rpc: () => ({ data: { status: "weird" }, error: null }), insert: () => ({ data: null, error: { message: "x" } }) });
  assert.deepEqual(await storeLead(db, { name: "A" }, okApprox), { kind: "failed" });
  restore();
});

test("invalid status passes through", async () => {
  const db = fake({ rpc: () => ({ data: { status: "invalid" }, error: null }), insert: () => { throw new Error("no"); } });
  assert.deepEqual(await storeLead(db, { name: "" }, okApprox), { kind: "invalid" });
});

test("degraded review insert is always pending + unverified", async () => {
  const restore = quiet();
  const rows = [];
  const db = fake({ rpc: () => ({ data: null, error: { message: "x" } }), insert: (_t, r) => { rows.push(...r); return { data: { id: 3 }, error: null }; } });
  await storeReview(db, { name: "R", email: "r@b.co", content: "hello", status: "approved", is_verified: true }, okApprox);
  restore();
  assert.equal(rows[0].status, "pending");
  assert.equal(rows[0].is_verified, false);
});
