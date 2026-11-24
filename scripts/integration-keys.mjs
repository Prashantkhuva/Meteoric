// Manage the dedicated read-only keys used by the Notion Worker (table public.integration_keys).
//
//   node --env-file=.env.staging scripts/integration-keys.mjs create "notion worker" [--expires-days 90]
//   node --env-file=.env.staging scripts/integration-keys.mjs list
//   node --env-file=.env.staging scripts/integration-keys.mjs revoke <id>
//   rotate = create a second key, put it in the Notion Worker secret, check it works, then revoke the old id.
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY of the project you are managing (run it from your
// own machine; the service-role key never goes into Notion). `create` prints the full key ONCE: copy it straight
// into the Notion Worker secret store. Only its SHA-256 hash is saved in the database.
//
// Safety: refuses to run against the production project (the ref hard-coded in the mobile app config) unless you
// pass --production.
import fs from "node:fs";
import { generateKey } from "../src/lib/notion-integration.ts";

const [cmd, arg] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const flag = (n) => process.argv.includes(`--${n}`);
const flagValue = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : null; };

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !SERVICE) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (use --env-file=.env.staging)."); process.exit(1); }

let prodRef = null;
try { prodRef = fs.readFileSync("mobile/lib/core/config.dart", "utf8").match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] || null; } catch { /* no mobile config */ }
if (prodRef && URL_.includes(prodRef) && !flag("production")) {
  console.error("Refusing: this URL is the production project. Use your staging project, or pass --production if you really mean it.");
  process.exit(2);
}

const api = async (path, init = {}) => {
  const res = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "content-type": "application/json", Prefer: "return=representation", ...(init.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
};

if (cmd === "create") {
  const label = arg || "notion worker";
  const days = Number(flagValue("expires-days") || 0);
  const k = generateKey();
  await api("integration_keys", { method: "POST", body: JSON.stringify({ id: k.id, label, key_hash: k.hash, scopes: ["leads:read"], expires_at: days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : null }) });
  console.log(`Created key id ${k.id} (${label}), scope leads:read${days > 0 ? `, expires in ${days} days` : ", no expiry"}.`);
  console.log("Copy this value into the Notion Worker secret now. It is not stored and cannot be shown again:\n");
  console.log(k.key);
} else if (cmd === "list") {
  const rows = await api("integration_keys?select=id,label,scopes,created_at,expires_at,revoked_at,last_used_at&order=created_at.desc");
  console.table(rows);
} else if (cmd === "revoke") {
  if (!/^[0-9a-f]{8}$/.test(arg || "")) { console.error("Usage: revoke <8-hex key id>"); process.exit(1); }
  const rows = await api(`integration_keys?id=eq.${arg}&revoked_at=is.null`, { method: "PATCH", body: JSON.stringify({ revoked_at: new Date().toISOString() }) });
  console.log(rows.length ? `Revoked key ${arg}. It stops working immediately.` : `No active key with id ${arg}.`);
} else {
  console.error("Commands: create [label] [--expires-days N] | list | revoke <id>");
  process.exit(1);
}
