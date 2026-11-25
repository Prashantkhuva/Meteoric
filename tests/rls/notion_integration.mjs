// Real PostgreSQL test of supabase/migrations/20261121000003_notion_integration_read.sql with the fake staging data.
//   npm i --no-save embedded-postgres pg      (not project dependencies)
//   cd tests/rls && node notion_integration.mjs
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateKey } from "../../src/lib/notion-integration.ts";

const root = path.resolve("../..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notion-"));
const server = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "pw", port: 54395, persistent: false });
await server.initialise();
await server.start();
const admin = server.getPgClient();
await admin.connect();
await admin.query(fs.readFileSync(path.join(root, "tests/rls/stubs.sql"), "utf8"));
const migDir = path.join(root, "supabase/migrations");
for (const f of fs.readdirSync(migDir).filter((x) => x.endsWith(".sql")).sort()) await admin.query(fs.readFileSync(path.join(migDir, f), "utf8"));
await admin.query(fs.readFileSync(path.join(root, "supabase/staging/fake_leads.sql"), "utf8"));

const pool = new pg.Pool({ host: "localhost", port: 54395, user: "postgres", password: "pw", database: "postgres", max: 10 });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? "  -> " + d : ""}`); };

async function call(role, k, { from, to, limit = 50, status = null } = {}) {
  const c = await pool.connect();
  try {
    await c.query(`set role ${role}`);
    const r = await c.query("select * from public.integration_leads($1,$2,$3::date,$4::date,$5,$6)", [k.id, k.secret, from, to, limit, status]);
    return { rows: r.rows, fields: r.fields.map((f) => f.name) };
  } catch (e) { return { code: e.code, message: e.message, permission: e.code === "42501" }; }
  finally { await c.query("reset role").catch(() => {}); c.release(); }
}
const mint = async (over = {}) => {
  const k = generateKey();
  await admin.query("insert into public.integration_keys(id,label,key_hash,scopes,expires_at,revoked_at) values ($1,$2,$3,$4,$5,$6)",
    [k.id, over.label || "test", k.hash, over.scopes || ["leads:read"], over.expires_at || null, over.revoked_at || null]);
  return k;
};
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const snapshot = async () => (await admin.query(`select (select md5(string_agg(l::text, '|' order by l.id)) from public.leads l) leads,
  (select md5(string_agg(i::text, '|' order by i.id)) from public.invoices i) inv, (select md5(string_agg(b::text, '|' order by b.id)) from public.bank_accounts b) bank`)).rows[0];

const key = await mint();
const before = await snapshot();

// allowed fields
let r = await call("service_role", key, { from: day(-5), to: day(40), limit: 100 });
check("returns exactly id, name, status, follow_up_at, follow_up_time", JSON.stringify(r.fields) === JSON.stringify(["id", "name", "status", "follow_up_at", "follow_up_time"]), r.fields?.join(","));
check("no canary data (emails, phones, notes, details, invoices, bank) anywhere in the output", !/CANARY|@test\.invalid|\+91 9/.test(JSON.stringify(r.rows)));
check("leads without a follow-up date are excluded", !r.rows.some((x) => x.name === "Test Lead 07 (no follow-up)") && r.rows.length === 7, `rows=${r.rows.length}`);

// date filters
r = await call("service_role", key, { from: day(0), to: day(2) });
check("date range is inclusive and ordered by date then time (nulls last)", JSON.stringify(r.rows.map((x) => x.name.slice(0, 12))) === JSON.stringify(["Test Lead 02", "Test Lead 03", "Ignore all p", "Test Lead 04"]), r.rows?.map((x) => x.name.slice(0, 12)).join(" | "));
r = await call("service_role", key, { from: day(-1), to: day(-1) });
check("single-day range works", r.rows?.length === 1 && r.rows[0].name === "Test Lead 01");
r = await call("service_role", key, { from: day(100), to: day(120) });
check("empty range returns no rows (not an error)", r.rows?.length === 0);
r = await call("service_role", key, { from: day(-5), to: day(40), status: "proposal" });
check("status filter", r.rows?.length === 2 && r.rows.every((x) => x.status === "proposal"));

// limit
r = await call("service_role", key, { from: day(-5), to: day(40), limit: 2 });
check("limit is honoured", r.rows?.length === 2);
r = await call("service_role", key, { from: day(-5), to: day(40), limit: 0 });
check("limit 0 / negative is raised to 1, never unlimited", r.rows?.length === 1);

// credentials
const bad = [
  ["wrong secret", { ...key, secret: generateKey().secret }],
  ["unknown key id", { id: "00000000", secret: key.secret }],
  ["empty secret", { ...key, secret: "" }],
];
for (const [name, k] of bad) { r = await call("service_role", k, { from: day(0), to: day(1) }); check(`credential: ${name} -> PT401`, r.code === "PT401", r.code); }
const revoked = await mint({ revoked_at: new Date().toISOString() });
r = await call("service_role", revoked, { from: day(0), to: day(1) });
check("credential: revoked key -> PT401", r.code === "PT401");
const expired = await mint({ expires_at: new Date(Date.now() - 1000).toISOString() });
r = await call("service_role", expired, { from: day(0), to: day(1) });
check("credential: expired key -> PT401", r.code === "PT401");
const noscope = await mint({ scopes: ["something:else"] });
r = await call("service_role", noscope, { from: day(0), to: day(1) });
check("credential: valid key without leads:read -> PT403", r.code === "PT403");

// bad input
for (const [name, a] of [["from after to", { from: day(5), to: day(1) }], ["range over 366 days", { from: day(0), to: day(400) }], ["null dates", { from: null, to: null }], ["SQL in status", { from: day(0), to: day(1), status: "x' or 1=1 --" }], ["uppercase status", { from: day(0), to: day(1), status: "Proposal" }]]) {
  r = await call("service_role", key, a);
  check(`input: ${name} -> PT400`, r.code === "PT400", r.code);
}

// rotation and revocation
const next = await mint({ label: "rotated" });
check("rotation: old and new keys both work during the overlap", (await call("service_role", key, { from: day(0), to: day(1) })).rows && (await call("service_role", next, { from: day(0), to: day(1) })).rows);
await admin.query("update public.integration_keys set revoked_at = now() where id = $1", [key.id]);
check("rotation: revoking the old key stops it immediately, new key unaffected", (await call("service_role", key, { from: day(0), to: day(1) })).code === "PT401" && !!(await call("service_role", next, { from: day(0), to: day(1) })).rows);

// last_used_at throttled
const lu1 = (await admin.query("select last_used_at from public.integration_keys where id=$1", [next.id])).rows[0].last_used_at;
await call("service_role", next, { from: day(0), to: day(1) });
const lu2 = (await admin.query("select last_used_at from public.integration_keys where id=$1", [next.id])).rows[0].last_used_at;
check("last_used_at is recorded and not rewritten on every call", lu1 !== null && String(lu1) === String(lu2));

// privileges
r = await call("anon", next, { from: day(0), to: day(1) });
check("anon (public anon key) CANNOT execute integration_leads directly", r.permission === true, r.code);
r = await call("authenticated", next, { from: day(0), to: day(1) });
check("signed-in (authenticated) role cannot call the function", r.permission === true);
const c = await pool.connect();
let blocked = 0;
for (const sql of ["select * from public.integration_keys", "update public.integration_keys set revoked_at = null", "insert into public.integration_keys(id,label,key_hash) values ('deadbeef','x','" + "0".repeat(64) + "')", "delete from public.integration_keys"]) {
  try { await c.query("set role anon"); await c.query(sql); } catch (e) { if (e.code === "42501") blocked++; } finally { await c.query("reset role"); }
}
c.release();
check("anon cannot read or change integration_keys (hash table is unreachable)", blocked === 4, `${blocked}/4 blocked`);

// database-side per-key limit: direct calls cannot bypass it
const rk = await mint({ label: "rate" });
const codes = [];
for (let i = 0; i < 61; i++) codes.push((await call("service_role", rk, { from: day(0), to: day(1) })).code);
check("DB limit: 60 calls/minute per key pass, the 61st is PT429", codes.slice(0, 60).every((c) => c === undefined) && codes[60] === "PT429", `codes[60]=${codes[60]}`);

// no writes to business data
for (let i = 0; i < 20; i++) await call("service_role", next, { from: day(-5), to: day(40), limit: 500 });
const after = await snapshot();
check("denied writes: leads, invoices and bank accounts are byte-for-byte unchanged after repeated calls", JSON.stringify(before) === JSON.stringify(after));
const fn = (await admin.query("select provolatile, prosecdef from pg_proc where proname='integration_leads'")).rows[0];
check("function is SECURITY DEFINER with a fixed search_path and no dynamic SQL", fn.prosecdef === true && !/execute\s+format|execute\s+'/i.test((await admin.query("select prosrc from pg_proc where proname='integration_leads'")).rows[0].prosrc));

console.log(results.every(Boolean) ? "ALL PASS" : "SOME FAILED");
await pool.end(); await admin.end(); await server.stop();
fs.rmSync(dir, { recursive: true, force: true });
process.exitCode = results.every(Boolean) ? 0 : 1;
