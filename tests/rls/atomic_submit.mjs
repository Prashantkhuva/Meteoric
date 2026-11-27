// Real PostgreSQL (embedded, multiple connections) test of supabase/migrations/20261121000002_atomic_public_submissions.sql.
// Truly parallel: every request runs on its own connection at the same time.
//   npm i --no-save embedded-postgres pg      (not project dependencies)
//   cd tests/rls && node atomic_submit.mjs
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve("../..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atomic-"));
const server = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "pw", port: 54397, persistent: false });
await server.initialise();
await server.start();
const admin = server.getPgClient();
await admin.connect();

await admin.query(`
create schema auth; create schema storage;
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, email text, encrypted_password text, raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif((nullif(current_setting('request.jwt.claims', true), '')::json)->>'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce((nullif(current_setting('request.jwt.claims', true), '')::json)->>'role', 'anon') $$;
create table storage.buckets(id text primary key, name text, public boolean default false);
create table storage.objects(id bigint generated always as identity primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
`);
const migDir = path.join(root, "supabase/migrations");
for (const f of fs.readdirSync(migDir).filter((x) => x.endsWith(".sql")).sort()) {
  if (f.startsWith("20261121000001")) continue; // roles/FCM migration is not needed here
  await admin.query(fs.readFileSync(path.join(migDir, f), "utf8"));
}

const pool = new pg.Pool({ host: "localhost", port: 54397, user: "postgres", password: "pw", database: "postgres", max: 60 });
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? "  -> " + d : ""}`); };
const asRole = async (role, sql, params) => {
  const c = await pool.connect();
  try { await c.query(`set role ${role}`); return (await c.query(sql, params)).rows; } finally { await c.query("reset role").catch(() => {}); c.release(); }
};
const submit = (lead, role = "service_role") => asRole(role, "select public.submit_lead($1::jsonb) as r", [JSON.stringify(lead)]).then((r) => r[0].r);
const submitReview = (rev) => asRole("service_role", "select public.submit_review($1::jsonb) as r", [JSON.stringify(rev)]).then((r) => r[0].r);
const count = async (table, where = "true") => (await admin.query(`select count(*)::int n from public.${table} where ${where}`)).rows[0].n;
const L = (o = {}) => ({ name: "T", email: "a@test.invalid", phone: "+91 99999 11111", details: "x", ...o });
const tally = (rs) => ({ ok: rs.filter((r) => r.status === "ok").length, limited: rs.filter((r) => r.status === "limited").length });

// negative control: the OLD pattern (count, then insert) with the same 40-way parallelism
await Promise.all(Array.from({ length: 40 }, async () => {
  const c = await pool.connect();
  try {
    const n = (await c.query("select count(*)::int n from public.leads where email='naive@test.invalid'")).rows[0].n;
    await new Promise((r) => setTimeout(r, 30));
    if (n < 3) await c.query("insert into public.leads(name,email) values ('naive','naive@test.invalid')");
  } finally { c.release(); }
}));
const naive = await count("leads", "email='naive@test.invalid'");
check("negative control: check-then-insert lets parallel requests exceed the limit (proves the test is sensitive)", naive > 3, `stored=${naive} (limit 3)`);

// 1. same email, 40 parallel
let rs = await Promise.all(Array.from({ length: 40 }, () => submit(L())));
check("40 parallel leads, one email: exactly 3 stored, 37 told to retry", tally(rs).ok === 3 && tally(rs).limited === 37 && (await count("leads", "email='a@test.invalid'")) === 3, JSON.stringify(tally(rs)));

// 2. case / whitespace variants are the same key
rs = await Promise.all(["B@Test.Invalid", " b@test.invalid ", "b@TEST.invalid", "B@test.invalid", "b@test.invalid"].map((e) => submit(L({ email: e }))));
check("case/whitespace variants of one email share the limit", tally(rs).ok === 3 && (await count("leads", "lower(email)='b@test.invalid'")) === 3, JSON.stringify(tally(rs)));

// 3. different emails never block each other
rs = await Promise.all(Array.from({ length: 30 }, (_, i) => submit(L({ email: `many${i}@test.invalid`, phone: `+91 9000000${String(i).padStart(3, "0")}` }))));
check("30 parallel leads from 30 different emails: all stored", tally(rs).ok === 30);

// 4. phone-only key
rs = await Promise.all(Array.from({ length: 10 }, () => submit({ name: "P", phone: "+91 98765 00000" })));
check("phone-only enquiries are limited by phone (3 of 10)", tally(rs).ok === 3);

// 5. retry_after is accurate; window expiry frees the key
const lim = await submit(L());
await admin.query("update public.leads set created_at = now() - interval '59 minutes' where id = (select id from public.leads where email='a@test.invalid' order by created_at limit 1)");
const lim2 = await submit(L());
check("limited response carries retry_after_seconds (about 1 hour, then about 60 s after the oldest ages)", lim.status === "limited" && lim.retry_after_seconds > 3000 && lim2.status === "limited" && lim2.retry_after_seconds <= 70, `${lim.retry_after_seconds}s -> ${lim2.retry_after_seconds}s`);
await admin.query("update public.leads set created_at = now() - interval '2 hours' where email='a@test.invalid'");
check("after the window passes the email can submit again", (await submit(L())).status === "ok");

// 6. server-forced fields and validation
await submit({ name: "F", email: "force@test.invalid", status: "won", source: "admin", id: 1 });
const f = (await admin.query("select status, source from public.leads where email='force@test.invalid'")).rows[0];
check("status/source cannot be injected (always inquiry / website)", f.status === "inquiry" && f.source === "website");
const before = await count("leads");
const inv = [await submit({ name: "", email: "x@test.invalid" }), await submit({ name: "N" })];
check("missing name or contact -> status invalid, nothing stored", inv.every((r) => r.status === "invalid") && (await count("leads")) === before);

// 7. reviews: 1 per email per day
rs = await Promise.all(Array.from({ length: 25 }, () => submitReview({ name: "R", email: "Rev@Test.invalid", rating: 5, content: "great", status: "approved", is_verified: true })));
const rv = (await admin.query("select status, is_verified from public.reviews where lower(email)='rev@test.invalid'")).rows;
check("25 parallel reviews, one email: exactly 1 stored, pending and unverified (injected status ignored)", tally(rs).ok === 1 && rv.length === 1 && rv[0].status === "pending" && rv[0].is_verified === false, JSON.stringify(tally(rs)));
await admin.query("update public.reviews set created_at = now() - interval '25 hours' where lower(email)='rev@test.invalid'");
check("review allowed again after 24 h", (await submitReview({ name: "R", email: "rev@test.invalid", content: "again" })).status === "ok");

// 8. only the service role may call them
let denied = 0;
for (const role of ["anon", "authenticated"]) { try { await submit(L({ email: "z@test.invalid" }), role); } catch { denied++; } }
check("anon and signed-in users cannot call submit_lead", denied === 2);

console.log(results.every(Boolean) ? "ALL PASS" : "SOME FAILED");
await pool.end(); await admin.end(); await server.stop();
fs.rmSync(dir, { recursive: true, force: true });
process.exitCode = results.every(Boolean) ? 0 : 1;
