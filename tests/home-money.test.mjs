import test from "node:test";
import assert from "node:assert/strict";
const { rangeShortcuts, collected, byMonth } =
  await import("../src/lib/home-money.ts");

test("range shortcuts cross the year and short months", () => {
  const r = Object.fromEntries(
    rangeShortcuts("2027-01-01").map((x) => [x.label, [x.from, x.to]]),
  );
  assert.deepEqual(r["Last month"], ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(r["Last 3 months"], ["2026-10-01", "2027-01-01"]);
  assert.deepEqual(r["Last 365 days"], ["2026-01-02", "2027-01-01"]);
  assert.equal(rangeShortcuts("2026-05-31")[1].from, "2026-02-28");
});

test("both ends of a range count, and months add up", () => {
  const p = [
    { day: "2026-11-30", amount: 1 },
    { day: "2026-12-01", amount: 2 },
    { day: "2026-12-31", amount: 4 },
    { day: "2027-01-01", amount: 8 },
  ];
  assert.equal(collected(p, { from: "2026-12-01", to: "2026-12-31" }), 6);
  const months = byMonth(p, "2027-01-15");
  assert.equal(months.length, 12);
  assert.deepEqual(months[0], { month: "2026-02", amount: 0 });
  assert.deepEqual(months[10], { month: "2026-12", amount: 6 });
  assert.deepEqual(months[11], { month: "2027-01", amount: 8 });
});
