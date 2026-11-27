import test from "node:test";
import assert from "node:assert/strict";
import {
  parseLeadInput,
  parseReviewInput,
  toPublicReview,
  PUBLIC_REVIEW_COLUMNS,
  SlidingWindowLimiter,
  checkEmailLimitApprox,
  floodLevel,
  retryMessage,
  getClientIp,
} from "../src/lib/public-forms.ts";

const lead = { name: "Asha Rao", email: "Asha@Example.com", phone: "+91 98765 43210", services: "Website", details: "Need a site", budget: "USD 2000" };

test("lead: valid input is normalised (email lowercased, trimmed)", () => {
  const r = parseLeadInput({ ...lead, name: "  Asha Rao  " });
  assert.equal(r.ok, true);
  assert.equal(r.data.email, "asha@example.com");
  assert.equal(r.data.name, "Asha Rao");
  assert.equal("hp" in r.data, false);
});
test("lead: country-code-only phone counts as no phone; email alone is fine", () => {
  const r = parseLeadInput({ name: "A", email: "a@b.co", phone: "+91 " });
  assert.equal(r.ok, true);
  assert.equal(r.data.phone, undefined);
});
test("lead: needs email or phone", () => {
  assert.equal(parseLeadInput({ name: "A", phone: "+91 " }).ok, false);
});
test("lead: rejects bad email, junk phone, missing/oversized name, oversized details", () => {
  assert.equal(parseLeadInput({ ...lead, email: "not-an-email" }).ok, false);
  assert.equal(parseLeadInput({ ...lead, phone: "call me <script>" }).ok, false);
  assert.equal(parseLeadInput({ ...lead, name: "" }).ok, false);
  assert.equal(parseLeadInput({ ...lead, name: "x".repeat(121) }).ok, false);
  assert.equal(parseLeadInput({ ...lead, details: "x".repeat(5001) }).ok, false);
});
test("lead: non-object / wrong types do not throw", () => {
  for (const bad of [null, undefined, 5, "x", [], { name: { a: 1 } }]) assert.equal(parseLeadInput(bad).ok, false);
});
test("lead: control and zero-width characters are stripped (no header/log injection)", () => {
  const r = parseLeadInput({ ...lead, name: "Asha\r\nBcc: x@y.z​\u0000" });
  assert.equal(r.ok, true);
  assert.equal(/[\r\n​\u0000]/.test(r.data.name), false);
});
test("lead: injected fields (source, status, ai_score, id) are dropped", () => {
  const r = parseLeadInput({ ...lead, source: "admin", status: "won", ai_score: 100, id: 5 });
  assert.equal(r.ok, true);
  for (const k of ["source", "status", "ai_score", "id"]) assert.equal(k in r.data, false);
});
test("lead: filled honeypot is flagged as bot, not an error", () => {
  const r = parseLeadInput({ ...lead, hp: "http://spam" });
  assert.deepEqual([r.ok, r.bot], [true, true]);
});

const review = { name: "Sam", email: "Sam@X.io", rating: 5, content: "Great work, thanks!" };
test("review: valid, email lowercased, rating coerced to int", () => {
  const r = parseReviewInput({ ...review, rating: "4" });
  assert.equal(r.ok, true);
  assert.equal(r.data.rating, 4);
  assert.equal(r.data.email, "sam@x.io");
});
test("review: rating out of range / fractional rejected", () => {
  for (const rating of [0, 6, 4.5, "abc", null]) assert.equal(parseReviewInput({ ...review, rating }).ok, false);
});
test("review: email required and valid; content length bounds", () => {
  assert.equal(parseReviewInput({ ...review, email: "" }).ok, false);
  assert.equal(parseReviewInput({ ...review, email: "x" }).ok, false);
  assert.equal(parseReviewInput({ ...review, content: "hi" }).ok, false);
  assert.equal(parseReviewInput({ ...review, content: "x".repeat(2001) }).ok, false);
});
test("review: injected status/is_verified are dropped (visitors cannot self-approve)", () => {
  const r = parseReviewInput({ ...review, status: "approved", is_verified: true });
  assert.equal(r.ok, true);
  assert.equal("status" in r.data, false);
  assert.equal("is_verified" in r.data, false);
});
test("review: honeypot", () => {
  assert.equal(parseReviewInput({ ...review, hp: "x" }).bot, true);
});

test("public review output never contains email, id, status or unknown fields", () => {
  const out = toPublicReview({ id: 9, email: "secret@x.io", status: "approved", extra: "x", content: "c", name: "n", role: "r", rating: 4, is_verified: true, created_at: "2026-01-01" });
  assert.deepEqual(Object.keys(out).sort(), ["company", "content", "created_at", "is_verified", "name", "project", "rating", "role"]);
  assert.equal(JSON.stringify(out).includes("secret@x.io"), false);
});
test("public review query never selects email", () => {
  assert.equal(/email|status|\*/.test(PUBLIC_REVIEW_COLUMNS.replace("is_verified", "")), false);
});

test("limiter: allows up to max in window, then blocks, then recovers", () => {
  let t = 0;
  const l = new SlidingWindowLimiter(3, 1000, () => t);
  assert.deepEqual([l.hit("ip"), l.hit("ip"), l.hit("ip"), l.hit("ip")], [true, true, true, false]);
  assert.equal(l.hit("other"), true);
  t = 1001;
  assert.equal(l.hit("ip"), true);
});

test("client ip: first x-forwarded-for hop, else x-real-ip, else null", () => {
  const h = (o) => ({ get: (k) => o[k] ?? null });
  assert.equal(getClientIp(h({ "x-forwarded-for": "1.2.3.4, 9.9.9.9" })), "1.2.3.4");
  assert.equal(getClientIp(h({ "x-real-ip": "5.6.7.8" })), "5.6.7.8");
  assert.equal(getClientIp(h({})), null);
});

test("approximate per-email check (degraded mode): over limit, ok, and a failed count lets the enquiry through", async () => {
  const mk = (n) => async () => n;
  assert.equal(await checkEmailLimitApprox("lead", "a@b.co", mk(3)), "email_limit");
  assert.equal(await checkEmailLimitApprox("lead", "a@b.co", mk(2)), "ok");
  assert.equal(await checkEmailLimitApprox("review", "a@b.co", mk(1)), "email_limit");
  assert.equal(await checkEmailLimitApprox("lead", "a@b.co", async () => null), "ok");
  assert.equal(await checkEmailLimitApprox("lead", undefined, mk(99)), "ok");
});

test("flood policy: normal, quiet (store but no side effects), hard ceiling; unknown count = quiet, never a silent drop", () => {
  assert.equal(floodLevel("lead", 0), "normal");
  assert.equal(floodLevel("lead", 39), "normal");
  assert.equal(floodLevel("lead", 40), "quiet");
  assert.equal(floodLevel("lead", 299), "quiet");
  assert.equal(floodLevel("lead", 300), "hard");
  assert.equal(floodLevel("lead", null), "quiet");
  assert.equal(floodLevel("review", 20), "quiet");
});

test("retry message is clear, human, and never says success", () => {
  assert.match(retryMessage(30), /try again in a minute/);
  assert.match(retryMessage(1500), /about 25 minutes/);
  assert.match(retryMessage(7200), /about 2 hours/);
  assert.match(retryMessage(3600), /about an hour/);
  assert.match(retryMessage(80000, "review"), /already received a review/);
  assert.doesNotMatch(retryMessage(60), /success|sent|thank you for your enquiry/i);
});

test("captcha token is read from the payload and stripped from the stored data", () => {
  const r = parseLeadInput({ ...lead, cf: "tok123" });
  assert.equal(r.token, "tok123");
  assert.equal("cf" in r.data, false);
  assert.equal(parseReviewInput({ ...review, cf: "t" }).token, "t");
});

test("free text keeps newlines but single-line fields do not", () => {
  const r = parseLeadInput({ ...lead, details: "line1\r\nline2", company: "A\nB" });
  assert.equal(r.data.details, "line1\nline2");
  assert.equal(r.data.company, "A B");
  assert.equal(parseReviewInput({ ...review, content: "good\n\nwork" }).data.content, "good\n\nwork");
});
