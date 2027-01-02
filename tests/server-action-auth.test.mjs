import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { denyUnlessCan, denyUnlessSelf } from "../src/lib/action-guards.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const ADMIN = {
  userId: "u-admin",
  role: "admin",
  perms: { view: true, write: true, send_email: true, self_ops: true },
};
const SPEAKER = {
  userId: "u-speaker",
  role: "speaker",
  perms: { view: true, write: false, send_email: false, self_ops: true },
};
const NO_ROLE = {
  userId: "u-none",
  role: "none",
  perms: { view: false, write: false, send_email: false, self_ops: false },
};

// --- Behaviour of the guards the two fixed actions use ---

test("checkOverdueInvoices guard: no session -> 401, no send_email -> 403, admin -> allowed", () => {
  assert.equal(denyUnlessCan(null, "send_email").status, 401);
  assert.equal(denyUnlessCan(undefined, "send_email").status, 401);
  assert.equal(denyUnlessCan(SPEAKER, "send_email").status, 403);
  assert.equal(denyUnlessCan(NO_ROLE, "send_email").status, 403);
  assert.equal(denyUnlessCan(ADMIN, "send_email"), null);
});

test("onboardUserComplete guard: no session -> 401; other user's id -> 403; own id -> allowed", () => {
  assert.equal(denyUnlessSelf(null, "u-admin").status, 401);
  assert.equal(denyUnlessSelf(SPEAKER, "u-admin").status, 403);
  assert.equal(denyUnlessSelf(ADMIN, "u-speaker").status, 403);
  assert.equal(denyUnlessSelf(NO_ROLE, "u-none").status, 403);
  assert.equal(denyUnlessSelf(ADMIN, "").status, 403);
  assert.equal(denyUnlessSelf(ADMIN, undefined).status, 403);
  assert.equal(denyUnlessSelf(ADMIN, "u-admin"), null);
  assert.equal(denyUnlessSelf(SPEAKER, "u-speaker"), null);
});

// --- Wiring: every exported server action checks the caller before touching data ---

const ACTION_FILES = [
  "app/admin/actions.ts",
  "app/admin/funnel/actions.js",
  "app/admin/search/actions.js",
  "src/lib/actions.ts",
  "app/oauth/consent/actions.ts",
];

// Intentionally callable without an admin session. Reason per entry.
const PUBLIC_ACTIONS = new Set([
  "createLead", // public contact form (validated, honeypot, rate limited in its module)
  "createReview", // public review form
  "getApprovedReviews", // approved testimonials shown on the public site
  "signOut", // ends the caller's own session only
  "getOutcomeAccess", // returns the caller's own permission booleans, no data
]);

// requireConsentUser: OAuth consent actions need the caller's own session (approve re-checks the role via consentDecision), not an admin permission.
const GUARD =
  /\b(assertCan|assertSelf|requireFunnelUser|requireSearchUser|requireConsentUser)\(/;
const DATA_ACCESS =
  /\b(getSupabase|getAdminClient|createClient|createServiceClient|bearerSupabase|runOverdueCheck)\(/;

function exportedActions(src) {
  const out = [];
  const re = /^export\s+async\s+function\s+(\w+)\s*\(/gm;
  let m;
  while ((m = re.exec(src))) {
    // Body = from the export to the next top-level closing brace.
    const rest = src.slice(m.index);
    const end = rest.search(/\n}\s*(\n|$)/);
    out.push({ name: m[1], body: rest.slice(0, end === -1 ? undefined : end) });
  }
  return out;
}

test("every exported server action calls a guard before any data access (except the public allowlist)", () => {
  const unguarded = [];
  let checked = 0;
  for (const file of ACTION_FILES) {
    const src = read(file);
    assert.match(
      src,
      /^["']use server["'];/,
      `${file} should be a "use server" module`,
    );
    for (const { name, body } of exportedActions(src)) {
      if (PUBLIC_ACTIONS.has(name)) continue;
      checked++;
      const guardAt = body.search(GUARD);
      const dataAt = body.search(DATA_ACCESS);
      if (guardAt === -1 || (dataAt !== -1 && dataAt < guardAt))
        unguarded.push(`${file}: ${name}`);
    }
  }
  assert.ok(checked > 50, `expected to scan many actions, scanned ${checked}`);
  assert.deepEqual(unguarded, []);
});

test("checkOverdueInvoices and onboardUserComplete use the intended guards", () => {
  const actions = exportedActions(read("app/admin/actions.ts"));
  const body = (n) => actions.find((a) => a.name === n)?.body || "";
  assert.match(body("checkOverdueInvoices"), /assertCan\("send_email"\)/);
  assert.match(body("onboardUserComplete"), /assertSelf\(userId\)/);
});

test("overdue logic lives outside any 'use server' module, and the cron no longer imports admin actions", () => {
  const core = read("src/lib/overdue-invoices.ts");
  assert.doesNotMatch(core, /^\s*["']use server["'];?\s*$/m);
  const cron = read("app/api/cron/check-overdue/route.ts");
  assert.doesNotMatch(cron, /admin\/actions/);
  assert.match(cron, /CRON_SECRET/);
  assert.match(cron, /runOverdueCheck\(/);
});

test("overdue reminders also cover invoices already flipped to overdue", () => {
  const core = read("src/lib/overdue-invoices.ts");
  assert.match(core, /\.in\("status", \["sent", "overdue", "partial"\]\)/);
  assert.doesNotMatch(core, /\.eq\("status", "sent"\)/);
});
