// Tests supabase/containment/containment_all_in_one.sql from a production-like pre-state (local emulator).
//   cd tests/rls && node combined_containment.mjs
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("../..");
const migDir = path.join(root, "supabase/migrations");
const verifyDir = path.join(root, "supabase/verify");
const combined = fs.readFileSync(path.join(root, "supabase/containment/containment_all_in_one.sql"), "utf8");
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? "  -> " + d : ""}`); };

const db = new PGlite();
await db.exec(fs.readFileSync("stubs.sql", "utf8"));
for (const f of fs.readdirSync(migDir).filter((x) => x.endsWith(".sql") && x < "20261121").sort()) await db.exec(fs.readFileSync(path.join(migDir, f), "utf8"));

const U_ADMIN = "00000000-0000-0000-0000-0000000000d4";
const U_SPEAKER = "00000000-0000-0000-0000-0000000000c3";
const U_OWNER = "00000000-0000-0000-0000-00000000000f";
const U_NOBODY = "00000000-0000-0000-0000-0000000000a1";
await db.exec(`
  insert into auth.users(id,email) values ('${U_ADMIN}','admin@test.invalid'),('${U_SPEAKER}','speaker@test.invalid'),('${U_OWNER}','owner@test.invalid'),('${U_NOBODY}','nobody@test.invalid');
  insert into public.user_roles(user_id, role, can_manage_users) values ('${U_ADMIN}','admin',false),('${U_SPEAKER}','speaker',false),('${U_OWNER}','superadmin',true);
  insert into public.leads(name,email,status) values ('seed lead','seed@test.invalid','inquiry');
  insert into public.clients(name) values ('seed client');
  insert into public.reviews(name,email,content,status) values ('r1','private1@test.invalid','x','pending'),('r2','private2@test.invalid','y','approved');
  insert into public.fcm_tokens(user_id, token) values ('${U_OWNER}','tok-owner');
`);

const snapSql = fs.readFileSync(path.join(verifyDir, "snapshot_for_rollback.sql"), "utf8").replace(/^--.*$/gm, "").trim().replace(/;\s*$/, "") + ";";
const snap = async () => (await db.query(snapSql)).rows[0].snapshot_sql || "";
const norm = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean).sort().join("\n");

async function as(role, uid, sql) {
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    if (uid) await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role })]);
    const r = await db.query(sql);
    await db.exec("rollback");
    return { ok: true, rows: r.rows.length, affected: r.affectedRows };
  } catch (e) {
    await db.exec("rollback");
    return { ok: false, err: e.message.slice(0, 60) };
  }
}

// ---- atomicity: a broken statement before commit must leave NOTHING applied
const before = await snap();
let failed = false;
try { await db.exec(combined.replace(/commit;\s*$/i, "select * from table_that_does_not_exist;\ncommit;")); } catch { failed = true; }
try { await db.exec("rollback"); } catch { /* already rolled back */ }
check("a failing statement aborts the transaction", failed);
check("after the failure NOTHING was applied (all-or-nothing)", norm(await snap()) === norm(before));

// ---- apply for real
await db.exec(combined);
check("combined containment applies cleanly from the production-like pre-state", true);

// ---- anonymous: no reads, no writes, no staff functions
for (const t of ["leads", "clients", "reviews", "fcm_tokens", "user_roles", "invoices", "bank_accounts", "sent_emails", "proposals", "projects"]) {
  const r = await as("anon", null, `select * from public.${t}`);
  check(`anon cannot read ${t}`, !r.ok || r.rows === 0, r.ok ? `rows=${r.rows}` : r.err);
}
for (const t of ["leads", "clients"]) {
  const r = await as("anon", null, `insert into public.${t}(name) values ('x')`);
  check(`anon cannot insert into ${t} (no forged status/source over REST)`, !r.ok, r.err || "");
}
let r = await as("anon", null, `insert into public.reviews(name,email,content,status,is_verified) values ('f','f@test.invalid','z','approved',true)`);
check("anon cannot insert a forged approved/verified review", !r.ok, r.err || "");
r = await as("anon", null, "select public.list_users_with_roles()");
check("anon cannot run list_users_with_roles", !r.ok, r.err || "");
r = await as("anon", null, `select public.set_user_role('${U_NOBODY}','admin')`);
check("anon cannot run set_user_role", !r.ok, r.err || "");
r = await as("anon", null, "select public.get_invoice_with_client(1,'nope')");
check("anon CAN still run the share-link RPC (by design)", r.ok);

// ---- signed-in staff keep access
for (const [who, uid] of [["admin", U_ADMIN], ["speaker", U_SPEAKER], ["superadmin", U_OWNER]]) {
  r = await as("authenticated", uid, "select * from public.leads");
  check(`${who} can read leads`, r.ok && r.rows === 1, `rows=${r.rows}`);
  r = await as("authenticated", uid, "select * from public.reviews");
  check(`${who} can read all reviews (moderation)`, r.ok && r.rows === 2, `rows=${r.rows}`);
  r = await as("authenticated", uid, "select * from public.user_roles");
  check(`${who} reads only their own role row`, r.ok && r.rows === 1, `rows=${r.rows}`);
  r = await as("authenticated", uid, "select public.list_users_with_roles()");
  check(`${who} can run list_users_with_roles (mobile)`, r.ok);
}
r = await as("authenticated", U_ADMIN, `update public.leads set status='won'`);
check("admin can update leads", r.ok && r.affected >= 1);
r = await as("authenticated", U_ADMIN, `update public.user_roles set role='superadmin' where user_id='${U_ADMIN}'`);
check("admin cannot self-promote in user_roles", !r.ok || r.affected === 0, r.err || `affected=${r.affected}`);
r = await as("authenticated", U_NOBODY, "select * from public.user_roles");
check("signed-in user without a role sees no role rows", r.ok && r.rows === 0);
r = await as("authenticated", U_ADMIN, `insert into public.fcm_tokens(user_id,token) values ('${U_OWNER}','spoof')`);
check("signed-in user cannot register a push token for someone else", !r.ok, r.err || "");
r = await as("authenticated", U_ADMIN, `insert into public.fcm_tokens(user_id,token) values ('${U_ADMIN}','mine')`);
check("signed-in user can register their own push token", r.ok);

// ---- SECURITY DEFINER functions: fixed search_path, and who may run them
const fn = await db.query(`select p.proname, p.prosecdef, p.proconfig::text as cfg,
    has_function_privilege('anon', p.oid, 'execute') as anon_x, has_function_privilege('authenticated', p.oid, 'execute') as auth_x
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef order by 1`);
for (const f of fn.rows) {
  check(`SECURITY DEFINER ${f.proname}: fixed search_path`, /search_path/.test(f.cfg || ""), f.cfg);
}
const anyAnon = fn.rows.filter((f) => f.anon_x).map((f) => f.proname).sort().join(",");
check("only the share-link RPCs are anon-executable", anyAnon === "get_invoice_with_client,get_proposal_with_lead", anyAnon);

// ---- rollback from the pre-state snapshot restores it exactly
const template = fs.readFileSync(path.join(verifyDir, "rollback_from_snapshot.sql"), "utf8");
await db.exec(template.replace("-- PASTE-SNAPSHOT-HERE", before));
// The rollback deliberately keeps the two ADDITIVE service-role-only functions (submit_lead, submit_review);
// everything else must match the pre-containment snapshot exactly.
const dropNew = (t) => t.split("\n").filter((l) => !/submit_(lead|review)\(/.test(l)).join("\n");
check("rollback restores the pre-containment policies and grants exactly (except the 2 new service-only functions)", norm(dropNew(await snap())) === norm(dropNew(before)));
r = await as("anon", null, "select public.list_users_with_roles()");
check("after rollback the exposure is back (proves the rollback is real)", r.ok);

console.log(results.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exitCode = results.every(Boolean) ? 0 : 1;
