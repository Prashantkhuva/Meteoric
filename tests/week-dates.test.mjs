import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
  resolve: (s, c, next) =>
    next(
      s.startsWith("@/")
        ? new URL(`../src/${s.slice(2)}.ts`, import.meta.url).href
        : s,
      c,
    ),
});
const { weekDates } = await import("../app/admin/cal-bookings/types.ts");

test("weeks start on Monday and follow the date in India", () => {
  const friday = new Date("2027-01-01T10:00:00Z");
  assert.equal(weekDates(0, friday)[0], "2026-12-28");
  assert.equal(weekDates(0, friday)[6], "2027-01-03");
  assert.equal(weekDates(-1, friday)[0], "2026-12-21");
  // Sunday evening in London is already Monday in India.
  assert.equal(weekDates(0, new Date("2027-01-03T20:00:00Z"))[0], "2027-01-04");
});
