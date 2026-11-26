import test from "node:test";
import assert from "node:assert/strict";
import { addDaysIst, bucketFor, planFollowUp, validFollowUpTime } from "../src/lib/lead-followup.ts";
import { istDate, istTime } from "../src/lib/ist.ts";

test("istTime returns the IST clock time, across the UTC day boundary", () => {
  assert.equal(istTime(new Date("2026-11-22T18:29:00Z")), "23:59");
  assert.equal(istTime(new Date("2026-11-22T18:31:00Z")), "00:01");
  assert.equal(istTime(new Date("2026-11-22T06:00:00Z")), "11:30");
});

// 2026-11-22 18:31 UTC = 2026-11-23 00:01 IST
const JUST_AFTER_IST_MIDNIGHT = istDate(new Date("2026-11-22T18:31:00Z"));
// 2026-11-22 18:29 UTC = 2026-11-22 23:59 IST
const JUST_BEFORE_IST_MIDNIGHT = istDate(new Date("2026-11-22T18:29:00Z"));

test("overdue vs due today uses IST: 23:59 IST on the 22nd, the 22nd is still today", () => {
  const s = { date: "2026-11-22", time: null, status: "pending" };
  assert.equal(bucketFor(s, JUST_BEFORE_IST_MIDNIGHT), "today");
  assert.equal(bucketFor(s, JUST_AFTER_IST_MIDNIGHT), "overdue");
});

test("a follow-up dated tomorrow in IST is upcoming even when UTC is still today", () => {
  const s = { date: "2026-11-23", time: null, status: "pending" };
  assert.equal(bucketFor(s, JUST_BEFORE_IST_MIDNIGHT), "upcoming"); // IST today is the 22nd
  assert.equal(bucketFor(s, JUST_AFTER_IST_MIDNIGHT), "today");     // IST today is the 23rd
});

test("a follow-up dated today whose IST time has passed is overdue; a later time is still due today", () => {
  const today = "2026-11-23";
  const s10 = { date: today, time: "10:00", status: "pending" };
  const s15 = { date: today, time: "15:00", status: "pending" };
  assert.equal(bucketFor(s10, today, "14:00"), "overdue");
  assert.equal(bucketFor(s15, today, "14:00"), "today");
  assert.equal(bucketFor({ date: today, time: null, status: "pending" }, today, "23:59"), "today");
});

test("rescheduled leads are bucketed by their date like pending ones", () => {
  const s = { date: "2026-11-20", time: "10:00", status: "rescheduled" };
  assert.equal(bucketFor(s, JUST_AFTER_IST_MIDNIGHT), "overdue");
});

test("completed and skipped follow-ups are closed, not overdue", () => {
  assert.equal(bucketFor({ date: "2026-11-01", time: null, status: "completed" }, JUST_AFTER_IST_MIDNIGHT), "closed");
  assert.equal(bucketFor({ date: "2026-11-01", time: null, status: "skipped" }, JUST_AFTER_IST_MIDNIGHT), "closed");
});

test("no date is 'none'", () => {
  assert.equal(bucketFor({ date: null, time: null, status: null }, JUST_AFTER_IST_MIDNIGHT), "none");
});

test("KEEP leaves date, time and status exactly as they are", () => {
  const cur = { date: "2026-11-20", time: "10:30", status: "pending" };
  const p = planFollowUp(cur, { mode: "keep" });
  assert.deepEqual(p.after, cur);
  assert.match(p.summary, /stays 2026-11-20 10:30/);
});

test("KEEP with no date says nothing is added", () => {
  const p = planFollowUp({ date: null, time: null, status: null }, { mode: "keep" });
  assert.deepEqual(p.after, { date: null, time: null, status: null });
});

test("a NEW DATE on a lead that had one becomes rescheduled and keeps the time unless a new time is given", () => {
  const cur = { date: "2026-11-20", time: "10:30", status: "pending" };
  const p = planFollowUp(cur, { mode: "set", date: "2026-11-27" });
  assert.deepEqual(p.after, { date: "2026-11-27", time: "10:30", status: "rescheduled" });
  assert.match(p.summary, /Time stays 10:30/);
});

test("a NEW DATE on a lead with no date becomes pending", () => {
  const p = planFollowUp({ date: null, time: null, status: null }, { mode: "set", date: "2026-11-27", time: "09:00" });
  assert.deepEqual(p.after, { date: "2026-11-27", time: "09:00", status: "pending" });
});

test("CLEAR removes date, time and status", () => {
  const p = planFollowUp({ date: "2026-11-20", time: "10:30", status: "pending" }, { mode: "clear" });
  assert.deepEqual(p.after, { date: null, time: null, status: null });
});

test("time validation rejects bad formats and accepts HH:MM", () => {
  assert.equal(validFollowUpTime("09:05"), true);
  assert.equal(validFollowUpTime("23:59"), true);
  assert.equal(validFollowUpTime("24:00"), false);
  assert.equal(validFollowUpTime("9:05"), false);
  assert.equal(validFollowUpTime("10:60"), false);
});

test("a RESCHEDULED follow-up whose new date is today is due today (appears in Today)", () => {
  const s = { date: "2026-11-23", time: "10:30", status: "rescheduled" };
  assert.equal(bucketFor(s, "2026-11-23", "09:00"), "today");
  assert.equal(bucketFor(s, "2026-11-23", "11:00"), "overdue");
  assert.equal(bucketFor({ date: "2026-11-25", time: null, status: "rescheduled" }, "2026-11-23", "09:00"), "upcoming");
});

test("addDaysIst rolls over month, year and leap-day boundaries", () => {
  assert.equal(addDaysIst("2026-11-26", 7), "2026-12-03");
  assert.equal(addDaysIst("2026-12-28", 7), "2027-01-04");
  assert.equal(addDaysIst("2028-02-26", 2), "2028-02-28");
  assert.equal(addDaysIst("2028-02-28", 1), "2028-02-29");
  assert.equal(addDaysIst("2026-11-26", 0), "2026-11-26");
});

test("7-day window uses the IST date: 18:45 UTC on 25 Nov is already 26 Nov in IST", () => {
  const now = new Date("2026-11-25T18:45:00Z");
  assert.equal(istDate(now), "2026-11-26");
  const until = addDaysIst(istDate(now), 7);
  assert.equal(until, "2026-12-03");
  // A follow-up dated 3 Dec is inside the window, 4 Dec is outside.
  assert.ok("2026-12-03" <= until);
  assert.ok(!("2026-12-04" <= until));
});

test("a follow-up at 00:30 IST today is due today; 23:30 IST yesterday is overdue", () => {
  const today = "2026-11-26";
  assert.equal(bucketFor({ date: today, time: "00:30", status: "pending" }, today, "08:00"), "overdue");
  assert.equal(bucketFor({ date: today, time: "09:00", status: "pending" }, today, "08:00"), "today");
  assert.equal(bucketFor({ date: "2026-11-25", time: "23:30", status: "pending" }, today, "08:00"), "overdue");
});
