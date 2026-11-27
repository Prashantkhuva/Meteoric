// Local staging-style checks against the rig (mock Supabase/Resend/Gemini + real Next dev server).
// Run: bash tests/rig/start.sh   then   node tests/rig/run-checks.mjs [forms|reviews|razorpay]
// Prints PASS / FAIL / NOT RUN per check. Never prints secrets or real customer data.
import fs from "node:fs";
import crypto from "node:crypto";

const WEB = process.env.RIG_WEB || "http://localhost:3995";
const MOCK = "http://127.0.0.1:54399";
const only = process.argv[2];
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, status: ok === null ? "NOT RUN" : ok ? "PASS" : "FAIL", detail });
  console.log(`${ok === null ? "NOT RUN" : ok ? "PASS   " : "FAIL   "} ${name}${detail ? "  -> " + detail : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const mock = {
  reset: () => fetch(MOCK + "/__reset").then((r) => r.json()),
  state: () => fetch(MOCK + "/__state").then((r) => r.json()),
  config: (c) => fetch(MOCK + "/__config", { method: "POST", body: JSON.stringify(c) }).then((r) => r.json()),
  seed: (s) => fetch(MOCK + "/__seed", { method: "POST", body: JSON.stringify(s) }).then((r) => r.json()),
};

await fetch(WEB + "/").catch(() => {}); // dev server compiles lazily: warm up so the action manifest exists
const manifest = JSON.parse(fs.readFileSync(".next/dev/server/server-reference-manifest.json", "utf8")).node;
const ID = Object.fromEntries(Object.entries(manifest).map(([id, v]) => [v.exportedName, id]));

let ipCounter = 0;
const freshIp = () => `10.1.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;

async function act(name, arg, ip = freshIp()) {
  const r = await fetch(WEB + "/", {
    method: "POST",
    headers: { "next-action": ID[name], "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", "x-forwarded-for": ip },
    body: JSON.stringify([arg]),
  });
  const text = await r.text();
  const m = text.match(/(?:^|\n)1:(\{.*\}|\[.*\])\s*(?:\n|$)/);
  let data = null;
  try { data = m ? JSON.parse(m[1]) : null; } catch { /* keep null */ }
  return { status: r.status, data, text };
}

const lead = (over = {}) => ({ name: "Rig Tester", email: `u${Math.random().toString(36).slice(2, 8)}@test.invalid`, phone: "+91 98765 43210", services: "Website", details: "Need a marketing site", budget: "USD 3000", ...over });
const review = (over = {}) => ({ name: "Rig Reviewer", email: `r${Math.random().toString(36).slice(2, 8)}@test.invalid`, role: "CTO", company: "Acme", project: "Site", rating: 5, content: "Great work, would recommend.", ...over });

async function forms() {
  console.log("\n## Lead form (server action createLead)");
  await mock.reset();
  let r = await act("createLead", lead({ details: "plain" }));
  await sleep(800);
  let s = await mock.state();
  check("L1 valid lead accepted", r.data?.success === true, `status=${r.status}`);
  check("L1 row stored as source=website, status=inquiry", s.db.leads.length === 1 && s.db.leads[0].source === "website" && s.db.leads[0].status === "inquiry");
  check("L1 admin notification + auto-reply emails sent", s.mails.some((m) => String(m.to).includes("admin@test.invalid")) && s.mails.some((m) => String(m.to).includes("@test.invalid") && !String(m.to).includes("admin@")), `mails=${s.mails.length}`);
  check("L1 in-app notification row created", s.db.notifications.length >= 1);
  check("L1 AI scoring ran and stored", s.db.leads[0].ai_category === "warm" && s.db.leads[0].ai_score === 50, `ai=${s.db.leads[0].ai_category}/${s.db.leads[0].ai_score}`);

  await mock.reset();
  r = await act("createLead", { ...lead(), source: "admin", status: "won", ai_score: 100, id: 777, ai_category: "hot" });
  await sleep(500);
  s = await mock.state();
  const row = s.db.leads[0];
  check("L2 injected source/status/ai_score/id are ignored", row && row.source === "website" && row.status === "inquiry" && row.ai_score !== 100 && row.id !== 777, row ? `source=${row.source} status=${row.status}` : "no row");

  await mock.reset();
  for (const [label, bad] of [["bad email", lead({ email: "nope" })], ["empty name", lead({ name: "" })], ["huge details", lead({ details: "x".repeat(6000) })], ["no contact", { name: "A" }], ["junk phone", lead({ phone: "<script>" })]]) {
    r = await act("createLead", bad);
    if (!(r.data?.success === false)) check(`L3 validation rejects ${label}`, false, JSON.stringify(r.data));
  }
  s = await mock.state();
  check("L3 invalid inputs rejected, nothing stored", s.db.leads.length === 0 && s.mails.length === 0);

  await mock.reset();
  r = await act("createLead", lead({ hp: "http://spam.example" }));
  await sleep(300);
  s = await mock.state();
  check("L4 honeypot: fake success, nothing stored or emailed", r.data?.success === true && s.db.leads.length === 0 && s.mails.length === 0);

  await mock.reset();
  const ip = `10.77.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
  const outs = [];
  for (let i = 0; i < 7; i++) outs.push((await act("createLead", lead({ details: "ip test" }), ip)).data?.success);
  check("L5 per-IP limit: 5 accepted then blocked", outs.slice(0, 5).every(Boolean) && outs.slice(5).every((x) => x === false), JSON.stringify(outs));

  await mock.reset();
  const mail = "same@test.invalid";
  const o2 = [];
  for (let i = 0; i < 5; i++) o2.push((await act("createLead", lead({ email: mail }))).data?.success);
  check("L6 per-email limit: 3 accepted then blocked (different IPs)", o2.slice(0, 3).every(Boolean) && o2.slice(3).every((x) => x === false), JSON.stringify(o2));

  console.log("\n## Rate-limit weaknesses (expected findings)");
  await mock.reset();
  const burst = await Promise.all(Array.from({ length: 15 }, () => act("createLead", lead({ email: "race@test.invalid" }))));
  await sleep(1500);
  s = await mock.state();
  const accepted = burst.filter((b) => b.data?.success).length;
  check("L7 RACE: 15 parallel same-email requests respect the 3/hour limit", s.db.leads.length <= 3, `stored=${s.db.leads.length}, accepted=${accepted}, emails sent=${s.mails.length}`);

  await mock.reset();
  await Promise.all(Array.from({ length: 40 }, () => act("createLead", lead())));
  r = await act("createLead", lead({ details: "legit customer" }));
  check("L8 GLOBAL EXHAUSTION: after 40 junk submissions a real customer can still submit", r.data?.success === true, `real customer result: ${JSON.stringify(r.data)}`);

  await mock.reset();
  await mock.config({ failCounts: true });
  const o3 = [];
  for (let i = 0; i < 6; i++) o3.push((await act("createLead", lead({ email: "failopen@test.invalid" }))).data?.success);
  await sleep(1200);
  s = await mock.state();
  await mock.config({ failCounts: false });
  check("L9 FAIL-OPEN: when the count query fails, per-email limit still holds", o3.filter(Boolean).length <= 3, `accepted=${o3.filter(Boolean).length}/6, emails sent=${s.mails.length}`);

  await mock.reset();
  await act("createLead", lead({ details: "SPAMMER buy cheap" }));
  await sleep(800);
  s = await mock.state();
  check("L10a AI spam lead: no auto-reply, no in-app notification", s.mails.length === 0 && s.db.notifications.length === 0, `mails=${s.mails.length} notifs=${s.db.notifications.length}`);
  await mock.reset();
  await act("createLead", lead({ details: "HOTLEAD big project" }));
  await sleep(800);
  s = await mock.state();
  check("L10b AI hot lead: priority alert email sent to admin", s.mails.some((m) => /hot|priority|urgent/i.test(m.subject || "")) || s.mails.length >= 2, `subjects=${JSON.stringify(s.mails.map((m) => m.subject))}`);

  await mock.reset();
  await act("createLead", lead({ name: "Eve\r\nBcc: victim@test.invalid" }));
  await sleep(600);
  s = await mock.state();
  check("L11 CRLF in name cannot inject headers (no newline in any subject/recipient)", s.mails.every((m) => !/[\r\n]/.test(m.subject || "") && !/[\r\n]/.test(String(m.to))) && s.mails.length > 0);
}

async function reviews() {
  console.log("\n## Reviews (server actions)");
  await mock.reset();
  await mock.seed({ reviews: [
    { name: "Approved One", email: "private-approved@test.invalid", content: "Loved it", rating: 5, status: "approved", is_verified: true, role: "CEO", company: "A", project: "p" },
    { name: "Pending Two", email: "private-pending@test.invalid", content: "Not yet", rating: 4, status: "pending", is_verified: false },
  ] });
  let r = await act("getApprovedReviews", undefined);
  const leaked = /private-(approved|pending)@/.test(r.text) || /"email"/.test(r.text) || /Pending Two/.test(r.text);
  check("R1 getApprovedReviews: only approved, no email field, no pending", !leaked && /Approved One/.test(r.text), `bytes=${r.text.length}`);
  check("R1b response has no status/id fields", !/"status"|"id":/.test(r.text));

  await mock.reset();
  r = await act("createReview", review());
  await sleep(600);
  let s = await mock.state();
  check("R2 review stored pending + unverified", r.data?.success === true && s.db.reviews[0]?.status === "pending" && s.db.reviews[0]?.is_verified === false);
  check("R2 admin notification + thank-you emails sent", s.mails.length >= 2, `mails=${s.mails.length}`);
  await mock.reset();
  await act("createReview", { ...review(), status: "approved", is_verified: true });
  s = await mock.state();
  check("R3 visitor cannot self-approve / self-verify via extra fields", s.db.reviews[0]?.status === "pending" && s.db.reviews[0]?.is_verified === false);
  await mock.reset();
  for (const bad of [review({ rating: 9 }), review({ rating: 0 }), review({ email: "x" }), review({ content: "hi" }), review({ name: "" })]) {
    const x = await act("createReview", bad);
    if (x.data?.success !== false) check("R4 invalid review rejected", false, JSON.stringify(bad).slice(0, 60));
  }
  s = await mock.state();
  check("R4 invalid reviews rejected, nothing stored", s.db.reviews.length === 0);
  await mock.reset();
  const e = "dup@test.invalid";
  const a = (await act("createReview", review({ email: e }))).data?.success;
  const b = (await act("createReview", review({ email: e }))).data?.success;
  check("R5 second review from same email within 24h blocked", a === true && b === false);
  await mock.reset();
  await act("createReview", review({ content: "HOTLEAD amazing" }));
  await sleep(600);
  s = await mock.state();
  check("R6 AI score >= 60 does NOT auto-publish by default (REVIEWS_AUTO_APPROVE off)", s.db.reviews[0]?.status === "pending");
  await mock.reset();
  const brev = await Promise.all(Array.from({ length: 10 }, () => act("createReview", review({ email: "race-review@test.invalid" }))));
  await sleep(800);
  s = await mock.state();
  check("R7 RACE: 10 parallel reviews from one email respect 1/day", s.db.reviews.length <= 1, `stored=${s.db.reviews.length}`);
}

async function limits() {
  console.log("\n## Atomic per-email limits, failure modes, flood policy (server actions)");
  const E = "limit@test.invalid";
  await mock.reset();
  const seq = [];
  let r;
  for (let i = 0; i < 4; i++) seq.push(await act("createLead", lead({ email: E })));
  let s = await mock.state();
  const refused = seq[3].data;
  check("N1 leads: 3 stored per email, the 4th is refused with success=false (never a silent success)", seq.slice(0, 3).every((x) => x.data?.success === true) && refused?.success === false && s.db.leads.length === 3);
  check("N1 refusal has a clear retry message and a retry time", refused?.code === "rate_limited" && /try again in/i.test(refused?.error || "") && refused?.retryAfterSeconds > 0, refused?.error);

  await mock.reset();
  const burst = await Promise.all(Array.from({ length: 20 }, () => act("createLead", lead({ email: "par@test.invalid" }))));
  await sleep(1200);
  s = await mock.state();
  const okN = burst.filter((b) => b.data?.success).length;
  const limN = burst.filter((b) => b.data?.success === false && b.data?.code === "rate_limited").length;
  check("N2 20 parallel requests, one email: exactly 3 stored; every refused caller is told so", s.db.leads.length === 3 && okN === 3 && limN === 17, `stored=${s.db.leads.length} accepted=${okN} refused=${limN}`);
  check("N2 emails sent only for the 3 stored (no mail for refused requests)", s.mails.length <= 6, `mails=${s.mails.length}`);

  await mock.reset();
  await mock.config({ failCounts: true });
  const o = [];
  for (let i = 0; i < 6; i++) o.push((await act("createLead", lead({ email: "fo@test.invalid" }))).data?.success);
  await sleep(800);
  s = await mock.state();
  await mock.config({ failCounts: false });
  check("N3 volume-count failure: per-email limit still holds (atomic, not count-based); stored <= 3", s.db.leads.length === 3, `stored=${s.db.leads.length}`);
  check("N3 volume-count failure: enquiries stored, but no auto-reply/AI emails (quiet mode)", s.mails.length === 0, `mails=${s.mails.length}`);

  await mock.reset();
  await Promise.all(Array.from({ length: 40 }, () => act("createLead", lead())));
  const real = await act("createLead", lead({ details: "legit customer" }));
  await sleep(500);
  s = await mock.state();
  check("N4 flood: after 40 junk submissions a real customer is STILL stored and told success", real.data?.success === true && s.db.leads.length === 41, `stored=${s.db.leads.length}`);
  const mailsBefore = s.mails.length;
  await act("createLead", lead({ details: "another" }));
  await sleep(500);
  const s2 = await mock.state();
  check("N4 flood: no auto-reply / AI / admin email during the flood (side effects gated)", s2.mails.length === mailsBefore, `new mails=${s2.mails.length - mailsBefore}`);

  await mock.reset();
  await mock.seed({ leads: Array.from({ length: 300 }, (_, i) => ({ name: "seed" + i, email: `seed${i}@test.invalid`, status: "inquiry" })) });
  const hard = await act("createLead", lead());
  s = await mock.state();
  check("N5 hard ceiling (300 per 10 min): explicit 'busy' error, nothing reported as sent, nothing stored", hard.data?.success === false && hard.data?.code === "busy" && s.db.leads.length === 300, hard.data?.error);

  console.log("\n## Limiter failure modes");
  await mock.reset();
  await mock.config({ rpcMode: "missing" });
  let d = [];
  for (let i = 0; i < 4; i++) d.push(await act("createLead", lead({ email: "deg@test.invalid" })));
  await sleep(600);
  s = await mock.state();
  check("F1 atomic function missing: enquiries are still STORED (degraded), approximate limit still stops the 4th", d.slice(0, 3).every((x) => x.data?.success) && d[3].data?.success === false && s.db.leads.length === 3, `stored=${s.db.leads.length}`);
  check("F1 degraded mode sends the admin a notification but NO auto-reply to the unverified address", s.mails.length === 3 && s.mails.every((m) => String(m.to).includes("admin@test.invalid")), `to=${JSON.stringify(s.mails.map((m) => m.to))}`);
  check("F1 degraded mode skips AI scoring", !s.log.some((l) => l.gemini));

  await mock.reset();
  await mock.config({ rpcMode: "error", insertFail: true });
  r = await act("createLead", lead({ details: "db is down" }));
  await sleep(500);
  s = await mock.state();
  check("F2 database down but email works: enquiry emailed to admin, visitor told success only because it was delivered", r.data?.success === true && r.data?.deferred === true && s.db.leads.length === 0 && s.mails.some((m) => /NOT SAVED/i.test(m.subject || "")), `subjects=${JSON.stringify(s.mails.map((m) => m.subject))}`);

  await mock.reset();
  await mock.config({ rpcMode: "error", insertFail: true, resendFail: true });
  r = await act("createLead", lead());
  s = await mock.state();
  check("F3 database AND email down: visitor is told it was NOT received (success=false) with an alternative", r.data?.success === false && r.data?.code === "failed" && /email|book a call/i.test(r.data?.error || "") && s.db.leads.length === 0, r.data?.error);
  await mock.config({ rpcMode: "ok", insertFail: false, resendFail: false });

  console.log("\n## Reviews");
  await mock.reset();
  const rb = await Promise.all(Array.from({ length: 12 }, () => act("createReview", review({ email: "rp@test.invalid" }))));
  await sleep(800);
  s = await mock.state();
  const rl = rb.filter((x) => x.data?.success === false);
  check("N6 reviews: 12 parallel from one email -> exactly 1 stored, 11 told clearly (no silent success)", s.db.reviews.length === 1 && rl.length === 11 && rl.every((x) => /already received a review/.test(x.data?.error || "")), `stored=${s.db.reviews.length}`);
  await mock.reset();
  await mock.config({ rpcMode: "error", insertFail: true });
  r = await act("createReview", review());
  await mock.config({ rpcMode: "ok", insertFail: false });
  check("N7 review cannot be stored: success=false with a retry message", r.data?.success === false && r.data?.code === "failed");
}

async function turnstileChecks() {
  console.log("\n## Turnstile (server enforcement; run against a server started with TURNSTILE_SECRET_KEY set)");
  await mock.reset();
  let r = await act("createLead", lead());
  check("T1 no token -> refused with a clear message, nothing stored", r.data?.success === false && r.data?.code === "verification_failed" && (await mock.state()).db.leads.length === 0, r.data?.error);
  r = await act("createLead", lead({ cf: "bad" }));
  check("T2 invalid token -> refused", r.data?.success === false && r.data?.code === "verification_failed");
  r = await act("createLead", lead({ cf: "good" }));
  await sleep(500);
  let s = await mock.state();
  check("T3 valid token -> stored and processed normally (auto-reply sent)", r.data?.success === true && s.db.leads.length === 1 && s.mails.length === 2, `mails=${s.mails.length}`);
  check("T3 the server asked Cloudflare to verify it", s.log.some((l) => l.turnstile === "good"));
  await mock.reset();
  r = await act("createLead", lead({ cf: "down" }));
  await sleep(500);
  s = await mock.state();
  check("T4 Cloudflare unreachable: enquiry is KEPT (degraded: stored, admin notified, no auto-reply)", r.data?.success === true && s.db.leads.length === 1 && s.mails.length === 1 && String(s.mails[0].to).includes("admin@test.invalid"), `mails=${JSON.stringify(s.mails.map((m) => m.to))}`);
  await mock.reset();
  r = await act("createReview", review());
  check("T5 reviews also require the token", r.data?.success === false && r.data?.code === "verification_failed");
  r = await act("createReview", review({ cf: "good" }));
  check("T5 review with valid token stored", r.data?.success === true && (await mock.state()).db.reviews.length === 1);
}

const arg = only || "all";
if (arg === "limits") { await limits(); }
else if (arg === "turnstile") { await turnstileChecks(); }
if (arg === "all" || arg === "forms") await forms();
if (arg === "all" || arg === "reviews") await reviews();
if (arg === "all") await limits();
if (arg === "all" || arg === "razorpay") {
  try { const mod = await import("./razorpay-checks.mjs"); await mod.run({ check, mock, sleep, WEB, MOCK }); } catch (e) { check("Razorpay suite", null, String(e.message).slice(0, 120)); }
}

console.log("\n=== summary ===");
for (const k of ["PASS", "FAIL", "NOT RUN"]) console.log(k, results.filter((x) => x.status === k).length);
fs.writeFileSync("tests/rig/.last-results.json", JSON.stringify(results, null, 1));
process.exitCode = results.some((x) => x.status === "FAIL") ? 1 : 0;
