// The mobile Home totals any picked dates from `payments`, so it must hold all money received and nothing else.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);
const { getInrRevenue } = await import("../src/lib/dashboard-inr.ts");

const invoice = (id, status, currency, total, paid_at, rate) => ({
  id,
  status,
  currency,
  total,
  paid_at,
  created_at: "2024-02-01T00:00:00Z",
  exchange_rate_to_usd: rate,
});
const db = (rows) => ({
  from: () => ({ select: async () => ({ data: rows }) }),
});

test("payments list paid invoices only, in INR", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ rates: { USD: 0.01 } }),
  );
  const { payments, revenuePeriods } = await getInrRevenue(
    db([
      invoice(1, "paid", "INR", 5000, "2024-03-10", 0.012),
      invoice(2, "paid", "USD", "20", "2024-04-01T10:00:00Z", 1),
      invoice(3, "paid", "INR", 700, null, 0.012),
      invoice(4, "sent", "INR", 900, null, 0.012),
    ]),
  );
  assert.deepEqual(
    payments.map((p) => [p.at, p.paidInr]),
    [
      ["2024-03-10T00:00:00.000Z", 5000],
      ["2024-04-01T10:00:00.000Z", 2000],
      ["2024-02-01T00:00:00.000Z", 700],
    ],
  );
  // Installed app versions still read these three.
  assert.deepEqual(Object.keys(revenuePeriods), ["week", "month", "year"]);
});

test("part payments count when they came in; the rest is still owed", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ rates: { USD: 0.01 } }),
  );
  const r = await getInrRevenue(
    db([
      {
        ...invoice(1, "partial", "INR", 1000, null, 0.012),
        due_date: "2024-03-01",
        payments: [{ amount: 400, paid_at: "2024-02-10T00:00:00Z" }],
      },
      // Marked paid by hand after one recorded installment.
      {
        ...invoice(2, "paid", "INR", 500, "2024-05-01", 0.012),
        payments: [{ amount: 200, paid_at: "2024-04-01T00:00:00Z" }],
      },
    ]),
  );
  assert.deepEqual(
    r.payments.map((p) => [p.at.slice(0, 10), p.paidInr]),
    [
      ["2024-02-10", 400],
      ["2024-04-01", 200],
      ["2024-05-01", 300],
    ],
  );
  assert.equal(r.totalRevenueInr, 900);
  assert.equal(r.totalOutstandingInr, 600);
  assert.equal(r.overdueTotalInr, 600);
});
