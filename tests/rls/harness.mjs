// Local-only RLS harness: PGlite (in-process Postgres) with minimal Supabase stubs.
// usage: node harness.mjs <stage>   stage = base | harden | proposed
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("../..");
const stage = process.argv[2] || "base";
const db = new PGlite();

const STUBS = `
create schema auth; create schema storage;
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text,
  email text, encrypted_password text, raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif((nullif(current_setting('request.jwt.claims', true), '')::json)->>'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as
  $$ select coalesce((nullif(current_setting('request.jwt.claims', true), '')::json)->>'role', 'anon') $$;
create table storage.buckets(id text primary key, name text, public boolean default false);
create table storage.objects(id bigint generated always as identity primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon, authenticated;
`;
await db.exec(STUBS);

const run = async (file, label) => {
  const sql = fs.readFileSync(file, "utf8");
  try {
    await db.exec(sql);
    return true;
  } catch (e) {
    console.log(`  ! ${label}: ${String(e.message).split("\n")[0]}`);
    return false;
  }
};

const migDir = path.join(root, "supabase/migrations");
const files = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
let failed = 0;
for (const f of files) {
  if (f.startsWith("20261121000001")) continue; // staged below (roles hardening)
  if (!(await run(path.join(migDir, f), f))) failed++;
}
console.log(`base migrations applied: ${files.length - 1 - failed}/${files.length - 1} ok`);

if (stage === "harden" || stage === "proposed") {
  await run(path.join(migDir, "20261121000001_harden_user_roles_and_fcm_rls.sql"), "harden");
}
if (stage === "proposed") {
  await db.exec(
    `insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000f','owner@test.invalid')
     on conflict do nothing;`,
  );
  const p = path.join(root, "supabase/proposed/20261122000001_staff_only_rls.sql");
  const sql = fs.readFileSync(p, "utf8").replaceAll("<OWNER_EMAIL>", "owner@test.invalid");
  try {
    await db.exec(sql);
  } catch (e) {
    console.log("  ! proposed:", String(e.message).split("\n")[0]);
  }
}

// ---- actors -------------------------------------------------------------
const A = "00000000-0000-0000-0000-0000000000a1"; // ordinary signed-in, no role row
const S = "00000000-0000-0000-0000-0000000000c3"; // speaker
const M = "00000000-0000-0000-0000-0000000000d4"; // admin
const O = "00000000-0000-0000-0000-00000000000f"; // superadmin (owner)
const seed = [
  `insert into auth.users(id,email) values ('${A}','nobody@test.invalid'),('${S}','speaker@test.invalid'),('${M}','admin@test.invalid'),('${O}','owner@test.invalid') on conflict do nothing`,
  `insert into public.user_roles(user_id, role, can_manage_users) values ('${S}','speaker',false),('${M}','admin',false),('${O}','superadmin',true) on conflict do nothing`,
  `insert into public.leads(name,status) values ('seed-lead','inquiry')`,
  `insert into public.clients(name) values ('seed-client')`,
  `insert into public.proposals(title) values ('seed-proposal')`,
  `insert into public.invoices(invoice_number) values ('INV-SEED')`,
  `insert into public.projects(name) values ('seed-project')`,
  `insert into public.sent_emails(subject,from_address,to_addresses) values ('seed-mail','a@test.invalid','{b@test.invalid}')`,
  `insert into public.reviews(name,email,content,status) values ('r1','private-1@test.invalid','x','pending'),('r2','private-2@test.invalid','y','approved')`,
  `insert into public.bank_accounts(label,bank_name,account_holder) values ('seed-bank','b','h')`,
  `insert into public.fcm_tokens(user_id, token) values ('${O}','tok-owner')`,
  `insert into storage.objects(bucket_id,name) values ('email-attachments','a.pdf')`,
];
for (const q of seed) await db.exec(q).catch((e) => console.log("  ! seed:", q.slice(0, 40), String(e.message).split(String.fromCharCode(10))[0]));

const actors = {
  anon: { role: "anon", claims: null },
  "signed-in(no role)": { role: "authenticated", claims: { sub: A, role: "authenticated" } },
  speaker: { role: "authenticated", claims: { sub: S, role: "authenticated" } },
  admin: { role: "authenticated", claims: { sub: M, role: "authenticated" } },
  superadmin: { role: "authenticated", claims: { sub: O, role: "authenticated" } },
};

async function as(actor, sql) {
  const a = actors[actor];
  await db.exec("begin");
  try {
    await db.exec(`set local role ${a.role}`);
    if (a.claims) await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(a.claims)]);
    const r = await db.query(sql);
    await db.exec("rollback");
    return r.affectedRows !== undefined && r.rows.length === 0 && /^\s*(insert|update|delete)/i.test(sql)
      ? `ok(${r.affectedRows})`
      : `ok(${r.rows.length})`;
  } catch (e) {
    await db.exec("rollback");
    return /permission denied/.test(e.message) ? "DENIED(priv)" : /row-level security/.test(e.message) ? "DENIED(rls)" : "ERR:" + e.message.split("\n")[0].slice(0, 40);
  }
}

const tables = ["leads", "clients", "proposals", "invoices", "projects", "bank_accounts", "reviews", "sent_emails"];
const rows = [];
for (const actor of Object.keys(actors)) {
  const row = { actor };
  for (const t of tables) {
    const sel = await as(actor, `select * from public.${t}`);
    row[t + ":R"] = sel.replace("ok(", "").replace(")", "");
  }
  row["INS leads"] = (await as(actor, `insert into public.leads(name) values ('x')`)).replace(/ok\(1\)/, "YES");
  row["UPD leads"] = (await as(actor, `update public.leads set status='won'`)).replace(/ok\([1-9]\)/, "YES");
  row["DEL clients"] = (await as(actor, `delete from public.clients`)).replace(/ok\([1-9]\)/, "YES");
  row["INS reviews approved"] = (await as(actor, `insert into public.reviews(name,email,content,status) values ('f','f@test.invalid','z','approved')`)).replace(/ok\(1\)/, "YES");
  row["roles R"] = (await as(actor, `select * from public.user_roles`)).replace("ok(", "").replace(")", "");
  row["roles self-promote"] = (await as(actor, `update public.user_roles set role='superadmin', can_manage_users=true where user_id='${S}'`)).replace(/ok\(1\)/, "YES");
  row["fcm R"] = (await as(actor, `select * from public.fcm_tokens`)).replace("ok(", "").replace(")", "");
  row["list_users rpc"] = (await as(actor, `select * from public.list_users_with_roles()`)).replace("ok(", "").replace(")", "");
  row["storage read"] = (await as(actor, `select * from storage.objects where bucket_id='email-attachments'`)).replace("ok(", "").replace(")", "");
  rows.push(row);
}
console.log(`\n=== stage: ${stage} ===  (R = rows visible; YES = write succeeded; DENIED = blocked)`);
for (const r of rows) {
  console.log(`\n[${r.actor}]`);
  console.log(Object.entries(r).filter(([k]) => k !== "actor").map(([k, v]) => `${k}=${v}`).join("  "));
}

// ---- assertions: FCM abuse + public-form access (service role) --------------------------------
const checks = [];
const check = (name, cond) => checks.push([name, !!cond]);
const NL = String.fromCharCode(10);

async function attempt(actor, attackSql, stateSql) {
  const a = { ...actors, service_role: { role: "service_role", claims: null } }[actor];
  await db.exec("begin");
  let ok = true;
  try {
    await db.exec(`set local role ${a.role}`);
    if (a.claims) await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(a.claims)]);
    await db.exec("savepoint s");
    try { await db.exec(attackSql); } catch { ok = false; await db.exec("rollback to s"); }
    await db.exec("reset role");
    const rows = stateSql ? (await db.query(stateSql)).rows : [];
    return { ok, rows };
  } finally { await db.exec("rollback"); }
}

if (stage !== "base") {
  const owner = `select user_id from public.fcm_tokens where token='tok-owner'`;
  let r = await attempt("speaker", `insert into public.fcm_tokens(user_id,token) values ('${O}','tok-new')`, `select count(*)::int n from public.fcm_tokens where token='tok-new'`);
  check("FCM: spoofing user_id=victim on a new token is rejected", !r.ok && r.rows[0].n === 0);
  r = await attempt("speaker", `insert into public.fcm_tokens(user_id,token) values ('${O}','tok-owner')`, owner);
  check("FCM: spoofing user_id=victim on victim's token is rejected and victim row survives", !r.ok && r.rows.length === 1 && r.rows[0].user_id === O);
  r = await attempt("speaker", `delete from public.fcm_tokens where token='tok-owner'`, owner);
  check("FCM: user cannot delete another user's token", r.rows.length === 1);
  r = await attempt("speaker", `update public.fcm_tokens set user_id='${S}' where token='tok-owner'`, owner);
  check("FCM: user cannot re-assign another user's token by UPDATE", r.rows.length === 1 && r.rows[0].user_id === O);
  r = await attempt("speaker", `select 1`, null);
  const seen = await as("speaker", `select * from public.fcm_tokens where token='tok-owner'`);
  check("FCM: user cannot read another user's token", seen === "ok(0)");
  r = await attempt("anon", `insert into public.fcm_tokens(user_id,token) values ('${O}','tok-anon')`, null);
  check("FCM: anon cannot insert tokens", !r.ok);
  r = await attempt("speaker", `insert into public.fcm_tokens(user_id,token) values ('${S}','tok-owner')`, owner);
  check("FCM (documented trade-off): a user who already KNOWS a token string can claim it (evicts old owner)", r.ok && r.rows[0]?.user_id === S);
  r = await attempt("signed-in(no role)", `insert into public.fcm_tokens(user_id,token) values ('${A}','tok-x')`, null);
  check(stage === "proposed" ? "FCM: non-staff account cannot register a token (proposed RLS)" : "FCM: non-staff account CAN register a token today (push fan-out is restricted in code)", stage === "proposed" ? !r.ok : r.ok);
}

// Public-form code path runs as the service role: must work in every stage, before and after the RLS change.
let r = await attempt("service_role", `insert into public.leads(name,email,source,status) values ('t','t@test.invalid','website','inquiry')`, `select count(*)::int n from public.leads where email='t@test.invalid'`);
check("forms: service role can insert a lead", r.ok && r.rows[0].n === 1);
r = await attempt("service_role", `insert into public.reviews(name,email,content,status,is_verified) values ('t','t@test.invalid','hello world','pending',false)`, `select count(*)::int n from public.reviews where email='t@test.invalid'`);
check("forms: service role can insert a pending review", r.ok && r.rows[0].n === 1);
r = await attempt("service_role", `select 1`, `select name,content,rating from public.reviews where status='approved'`);
check("forms: public review query returns approved rows only (r2) and no email column requested", r.rows.length === 1 && r.rows[0].name === "r2" && !("email" in r.rows[0]));
r = await attempt("service_role", `select 1`, `select count(*)::int n from public.leads where created_at >= now() - interval '1 hour'`);
check("forms: rate-limit count query works as service role", r.rows[0].n >= 1);
if (stage === "proposed") {
  check("forms: anon cannot insert leads directly", !(await attempt("anon", `insert into public.leads(name) values ('x')`, null)).ok);
  check("forms: anon cannot read reviews directly (so emails cannot leak)", !(await attempt("anon", `select email from public.reviews`, null)).ok);
}

console.log(NL + "=== assertions (" + stage + ") ===");
for (const [n, ok] of checks) console.log((ok ? "PASS " : "FAIL ") + n);
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
