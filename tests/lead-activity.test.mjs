import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, samePhone } from "../src/lib/phone.ts";
import { istDate, followUpBucket } from "../src/lib/ist.ts";

test("Indian numbers in every common form normalise to the same +91 number", () => {
  for (const raw of ["+91 98765 43210", "+91-98765-43210", "0091 98765 43210", "098765 43210", "9876543210", "919876543210"]) {
    assert.equal(normalizePhone(raw).e164, "+919876543210", raw);
  }
});

test("a national number without a country code is NOT guessed outside India", () => {
  const r = normalizePhone("2025550123");
  assert.equal(r.e164, null);
  assert.equal(r.reason, "needs_country_code");
});

test("numbers from outside India keep their own country code", () => {
  assert.equal(normalizePhone("+1 (415) 555-0100").e164, "+14155550100");
  assert.equal(normalizePhone("+44 20 7946 0958").e164, "+442079460958");
  assert.equal(normalizePhone("+971 50 123 4567").country, "AE");
  assert.equal(normalizePhone("0044 20 7946 0958").e164, "+442079460958");
});

test("an Indian-looking number with a foreign code is not treated as Indian", () => {
  assert.equal(normalizePhone("+1 9876543210").e164, "+19876543210");
  assert.notEqual(normalizePhone("+1 9876543210").e164, "+919876543210");
});

test("junk and out-of-range numbers are rejected, not stored as matches", () => {
  for (const raw of ["", "   ", "abc", "+12", "+1234567890123456", null, undefined, 123]) {
    assert.equal(normalizePhone(raw).e164, null, String(raw));
  }
});

test("samePhone only matches confident, identical normalisations", () => {
  assert.equal(samePhone("+91 98765 43210", "098765-43210"), true);
  assert.equal(samePhone("2025550123", "2025550123"), false); // both unverified: no match
  assert.equal(samePhone("+1 415 555 0100", "+91 98765 43210"), false);
});

test("IST date boundary: 18:29:59 UTC is still the previous IST day; 18:30:00 UTC is the next", () => {
  assert.equal(istDate(new Date("2026-11-22T18:29:59Z")), "2026-11-22");
  assert.equal(istDate(new Date("2026-11-22T18:30:00Z")), "2026-11-23");
});

test("IST date boundary across a month and a year end", () => {
  assert.equal(istDate(new Date("2026-11-30T18:45:00Z")), "2026-12-01");
  assert.equal(istDate(new Date("2026-12-31T18:45:00Z")), "2027-01-01");
});

test("follow-up buckets use IST today, not UTC today", () => {
  const justAfterIstMidnight = new Date("2026-11-22T18:31:00Z"); // IST 2026-11-23 00:01
  assert.equal(followUpBucket("2026-11-22", justAfterIstMidnight), "overdue");
  assert.equal(followUpBucket("2026-11-23", justAfterIstMidnight), "today");
  assert.equal(followUpBucket("2026-11-24", justAfterIstMidnight), "upcoming");
  assert.equal(followUpBucket(null, justAfterIstMidnight), "none");
});
