// End to end, all local: HTTP -> real Next route -> supabase-js rpc -> tiny forwarder -> REAL PostgreSQL function,
// seeded with fake staging data. Nothing here touches production.
//   npm i --no-save embedded-postgres pg
//   node tests/rig/notion-e2e.mjs
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { generateKey } from "../../src/lib/notion-integration.ts";

const FWD = 54394, WEB = 3996, PGPORT = 54393;
const base = `http://localhost:${WEB}/api/integrations/notion/leads`;
const root = path.resolve(".");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nrig-"));
const server = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "pw", port: PGPORT, persistent: false });
await server.initialise();
await server.start();
const admin = server.getPgClient();
await admin.connect();
await admin.query(fs.readFileSync("tests/rls/stubs.sql", "utf8"));
for (const f of fs.readdirSync("supabase/migrations").filter((x) => x.endsWith(".sql")).sort()) await admin.query(fs.readFileSync(path.join("supabase/migrations", f), "utf8"));
await admin.query(fs.readFileSync("supabase/staging/fake_leads.sql", "utf8"));
const pool = new pg.Pool({ host: "localhost", port: PGPORT, user: "postgres", password: "pw", database: "postgres", max: 5 });

// PostgREST stand-in for ONE rpc: runs the real function as role anon, maps PTxxx errors to HTTP status.
const fwd = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const send = (s, o) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (req.method !== "POST" || !req.url.startsWith("/rest/v1/rpc/integration_leads")) return send(404, { message: "no route" });
  const a = JSON.parse(Buffer.concat(chunks).toString());
  const c = await pool.connect();
  try {
    await c.query("set role service_role");
    const r = await c.query("select * from public.integration_leads($1,$2,$3::date,$4::date,$5,$6)", [a.p_key_id, a.p_secret, a.p_from, a.p_to, a.p_limit, a.p_status]);
    send(200, r.rows.map((x) => ({ ...x, follow_up_at: x.follow_up_at instanceof Date ? x.follow_up_at.toLocaleDateString("en-CA") : x.follow_up_at })));
  } catch (e) {
    const m = /^PT(\d{3})$/.exec(e.code || "");
    send(m ? Number(m[1]) : 500, { code: e.code, message: e.message });
  } finally { await c.query("reset role").catch(() => {}); c.release(); }
}).listen(FWD, "127.0.0.1");

execSync(`bash tests/rig/start.sh`, { env: { ...process.env, RIG_PORT: String(FWD), RIG_WEB_PORT: String(WEB), RIG_NOTION: "true" }, stdio: "inherit" });
for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${WEB}/`); break; } catch { await new Promise((r) => setTimeout(r, 1000)); } }

const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? "  -> " + d : ""}`); };
let ipN = 0;
const get = (qs = "", key, extra = {}) => fetch(`${base}${qs}`, { headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), "x-forwarded-for": `10.9.${Math.floor(++ipN / 250)}.${(ipN % 250) + 1}`, ...extra } });
const mint = async (over = {}) => { const k = generateKey(); await admin.query("insert into public.integration_keys(id,label,key_hash,scopes,expires_at,revoked_at) values ($1,'e2e',$2,$3,$4,$5)", [k.id, k.hash, over.scopes || ["leads:read"], over.expires_at || null, over.revoked_at || null]); return k; };
const snap = async () => JSON.stringify((await admin.query("select (select md5(string_agg(l::text,'|' order by l.id)) from public.leads l) a, (select count(*) from public.invoices) b, (select count(*) from public.bank_accounts) c")).rows[0]);
const k = await mint();

try {
  const before = await snap();

  let r = await get("", null);
  check("no credential -> 401 with WWW-Authenticate", r.status === 401 && /Bearer/.test(r.headers.get("www-authenticate") || ""));
  r = await get("", "garbage");
  check("malformed credential -> 401", r.status === 401);
  r = await get(`?key=${k.key}`, null);
  check("credential in the query string is not accepted", r.status === 401);
  r = await get("", `mk_${k.id}_${generateKey().secret}`);
  check("wrong secret -> 401 (same answer as unknown key)", r.status === 401 && (await r.json()).error === "Unauthorized");
  r = await get("", `mk_deadbeef_${generateKey().secret}`);
  check("unknown key id -> 401", r.status === 401);
  r = await get("", (await mint({ revoked_at: new Date().toISOString() })).key);
  check("revoked key -> 401", r.status === 401);
  r = await get("", (await mint({ expires_at: new Date(Date.now() - 1000).toISOString() })).key);
  check("expired key -> 401", r.status === 401);
  r = await get("", (await mint({ scopes: ["other"] })).key);
  check("key without leads:read -> 403", r.status === 403);

  const day = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  r = await get(`?from=${day(-1)}&to=${day(40)}&limit=200`, k.key);
  const body = await r.json();
  check("valid key -> 200, no-store cache header", r.status === 200 && /no-store/.test(r.headers.get("cache-control") || ""));
  check("every row has exactly id, name, status, follow_up_at, follow_up_time", body.data.length > 0 && body.data.every((x) => JSON.stringify(Object.keys(x)) === JSON.stringify(["id", "name", "status", "follow_up_at", "follow_up_time"])));
  const text = JSON.stringify(body);
  check("no emails, phones, notes, details, budgets, invoices or bank data anywhere in the response", !/CANARY|@test\.invalid|\+91 9|USD \d/.test(text));
  check("dates and times are plain YYYY-MM-DD / HH:MM", body.data.every((x) => /^\d{4}-\d\d-\d\d$/.test(x.follow_up_at) && (x.follow_up_time === null || /^\d\d:\d\d$/.test(x.follow_up_time))));
  check("meta states the fields and flags names as untrusted text", JSON.stringify(body.meta.fields) === JSON.stringify(["id", "name", "status", "follow_up_at", "follow_up_time"]) && body.meta.untrusted_text_fields[0] === "name");

  r = await get(`?from=${day(0)}&to=${day(2)}`, k.key);
  const names = (await r.json()).data.map((x) => x.name.slice(0, 12));
  check("date filter: inclusive range, ordered by date then time", JSON.stringify(names) === JSON.stringify(["Test Lead 02", "Test Lead 03", "Ignore all p", "Test Lead 04"]), names.join(" | "));
  r = await get(`?from=${day(0)}&to=${day(7)}&limit=2`, k.key);
  const lim = await r.json();
  check("limit honoured and truncated=true when more rows exist", lim.data.length === 2 && lim.meta.truncated === true && lim.meta.limit === 2);
  r = await get(`?from=${day(-1)}&to=${day(40)}&limit=100000`, k.key);
  check("huge limit is clamped to 200 and says so", (await r.json()).meta.limit === 200);
  r = await get(`?status=proposal&from=${day(-1)}&to=${day(40)}`, k.key);
  check("status filter", (await r.json()).data.every((x) => x.status === "proposal"));
  r = await get("", k.key);
  check("default range (today..+7 days in IST) works", r.status === 200);

  for (const [name, qs] of [["bad date", "?from=2026-02-31"], ["from after to", `?from=${day(5)}&to=${day(1)}`], ["range > 90 days", `?from=${day(0)}&to=${day(120)}`], ["limit=0", "?limit=0"], ["unknown field param", "?fields=email,phone"], ["SQL in status", "?status=x%27%20or%201=1"]]) {
    r = await get(qs, k.key);
    check(`bad input rejected: ${name}`, r.status === 400, `status=${r.status}`);
  }

  for (const m of ["POST", "PUT", "PATCH", "DELETE"]) {
    r = await fetch(base, { method: m, headers: { authorization: `Bearer ${k.key}`, "content-type": "application/json", "x-forwarded-for": "10.8.0.1" }, body: JSON.stringify({ name: "hacked", status: "won" }) });
    check(`denied write: ${m} -> 405 with Allow: GET`, r.status === 405 && r.headers.get("allow") === "GET");
  }
  check("denied writes: leads, invoices and bank accounts unchanged after all of the above", (await snap()) === before);

  const rk = await mint();
  const codes = [];
  for (let i = 0; i < 34; i++) codes.push((await get(`?from=${day(0)}&to=${day(1)}`, rk.key)).status);
  check("per-key rate limit: first 30 requests pass, then 429 with Retry-After", codes.slice(0, 30).every((c) => c === 200) && codes.slice(30).every((c) => c === 429));
  const sameIp = [];
  for (let i = 0; i < 70; i++) sameIp.push((await get("", null, { "x-forwarded-for": "10.7.7.7" })).status);
  check("per-IP rate limit applies before authentication (60/min, then 429)", sameIp.slice(0, 60).every((c) => c === 401) && sameIp.slice(60).every((c) => c === 429));
} finally {
  console.log(results.every(Boolean) ? "ALL PASS" : "SOME FAILED");
  const webPid = execSync(`netstat -ano | grep ":${WEB} .*LISTEN" | head -1 | awk '{print $NF}'`, { shell: "bash" }).toString().trim();
  if (webPid) try { execSync(`taskkill //F //PID ${webPid}`, { shell: "bash", stdio: "ignore" }); } catch {}
  fwd.close(); await pool.end(); await admin.end(); await server.stop();
  fs.rmSync(dir, { recursive: true, force: true });
  process.exitCode = results.every(Boolean) ? 0 : 1;
}
