// Parity: the extracted getStats (src/lib/dashboard-stats.ts) must return exactly what the legacy
// overview route getStats (frozen in tests/fixtures) returns, and issue the same queries, on the same data.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { getStatsLegacy } from "./fixtures/dashboard-stats-legacy.ts";

// The "@/" alias only resolves through this test-only hook; the production import is unchanged.
register("./fixtures/alias-hook.mjs", import.meta.url);
const { getStats } = await import("../src/lib/dashboard-stats.ts");

const iso = (d) => new Date(d).toISOString();
const now = new Date();
const thisMonth = iso(new Date(now.getFullYear(), now.getMonth(), 3, 12));
const lastMonth = iso(new Date(now.getFullYear(), now.getMonth() - 1, 10, 12));
const old = iso(new Date(now.getFullYear() - 1, 0, 5, 12));

const fixture = {
  leads: [
    { id: 1, status: "completed", created_at: thisMonth, name: "A" },
    { id: 2, status: "new", created_at: lastMonth, name: "B" },
    { id: 3, status: "lost", created_at: old, name: "C" },
  ],
  clients: [
    { id: 1, name: "Acme", created_at: thisMonth },
    { id: 2, name: "Beta", created_at: lastMonth },
  ],
  invoices: [
    {
      id: 1,
      status: "paid",
      total: 1000,
      currency: "USD",
      created_at: thisMonth,
      paid_at: thisMonth,
      exchange_rate_to_usd: 1,
    },
    {
      id: 2,
      status: "sent",
      total: 500,
      currency: "EUR",
      created_at: lastMonth,
      paid_at: null,
      exchange_rate_to_usd: 1.1,
    },
    {
      id: 3,
      status: "overdue",
      total: "200",
      currency: "USD",
      created_at: lastMonth,
      paid_at: null,
      exchange_rate_to_usd: "1",
    },
  ],
  projects: [
    { id: 1, status: "in_progress" },
    { id: 2, status: "completed" },
    { id: 3, status: "planning" },
  ],
};

// Fake Supabase query builder: records every chained call, resolves to fixture rows.
function fakeSupabase(log) {
  const from = (table) => {
    const rows = fixture[table] ?? [];
    const calls = [];
    log.push({ table, calls });
    const builder = new Proxy(function () {}, {
      get(_t, prop) {
        if (prop === "then") {
          const result = { data: rows, count: rows.length, error: null };
          return (ok, err) => Promise.resolve(result).then(ok, err);
        }
        return (...args) => {
          calls.push([String(prop), args]);
          return builder;
        };
      },
    });
    return builder;
  };
  return { from, auth: { getUser: async () => ({ data: { user: null } }) } };
}

test("a part payment counts as revenue and only the rest is outstanding", async () => {
  const before = await getStats(fakeSupabase([]));
  fixture.invoices.push({
    id: 4,
    status: "partial",
    total: 900,
    currency: "USD",
    created_at: thisMonth,
    paid_at: null,
    exchange_rate_to_usd: 1,
    payments: [{ amount: 300, paid_at: thisMonth }],
  });
  const after = await getStats(fakeSupabase([]));
  fixture.invoices.pop();
  assert.equal(after.totalRevenue - before.totalRevenue, 300);
  assert.equal(after.totalOutstanding - before.totalOutstanding, 600);
});

test("extracted getStats matches legacy overview getStats on identical data and queries", async () => {
  const oldLog = [];
  const newLog = [];
  const legacy = await getStatsLegacy(fakeSupabase(oldLog));
  const extracted = await getStats(fakeSupabase(newLog));
  assert.ok(legacy, "legacy produced output");
  assert.equal(legacy.totalLeads, 3, "fixture actually flowed through");
  assert.equal(legacy.totalClients, 2);
  assert.deepEqual(extracted, legacy);
  // Timestamps are taken from the clock at call time, so ms differ between the two runs; mask them only.
  const norm = (log) =>
    JSON.stringify(log)
      // Added after the extraction, for part payments.
      .replace(", payments:invoice_payments(amount, paid_at)", "")
      .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, "<ts>");
  assert.equal(norm(newLog), norm(oldLog), "same query chains in same order");
});
