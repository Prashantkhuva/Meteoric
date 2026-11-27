// Mock-based tests of the Razorpay settlement flow (webhook and verify-payment both call settleRazorpayPayment).
// No network, no database, no email: see tests/mocks/. Fake ids and amounts only.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./mocks/hooks.mjs", import.meta.url);
const { settleRazorpayPayment } = await import("../src/lib/razorpay-settle.ts");

const ORDER = {
  id: "order_test_1",
  amount: 1999,
  currency: "USD",
  receipt: "INV-T-7",
  notes: { invoice_id: 7 },
};
const PAY = {
  id: "pay_test_1",
  order_id: "order_test_1",
  amount: 1999,
  currency: "USD",
  status: "captured",
};
const INV = {
  id: 7,
  invoice_number: "INV-T-7",
  status: "sent",
  total: "19.99",
  currency: "USD",
};

function fresh(over = {}) {
  globalThis.__mock = {
    order: ORDER,
    payment: PAY,
    invoiceRows: [INV],
    updateResult: [{ id: 7 }],
    nowRow: { status: "paid" },
    fullRow: {
      id: 7,
      invoice_number: "INV-T-7",
      total: "19.99",
      currency: "USD",
      status: "paid",
      client: { name: "Test Client", email: "client@example.invalid" },
    },
    updates: [],
    notifs: [],
    emailCalls: [],
    fetchedOrders: [],
    fetchedPayments: [],
    emailFails: false,
    razorpayDown: false,
    lookupError: null,
    ...over,
  };
  return globalThis.__mock;
}

// Silence the expected review/error logs, but keep them so we can inspect them.
async function quiet(fn) {
  const logs = [];
  const orig = { err: console.error, log: console.log };
  console.error = (...a) => logs.push(a.join(" "));
  console.log = (...a) => logs.push(a.join(" "));
  try {
    return { result: await fn(), logs };
  } finally {
    console.error = orig.err;
    console.log = orig.log;
  }
}

test("captured payment, unpaid invoice: marked paid once, confirmation email and notification", async () => {
  const m = fresh();
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "paid");
  assert.equal(m.updates.length, 1);
  assert.deepEqual(m.updates[0].vals, {
    status: "paid",
    paid_at: m.updates[0].vals.paid_at,
  });
  assert.ok(
    m.updates[0].filters.some(([c, v]) => c === "id" && v === 7),
    "update is pinned to the invoice id",
  );
  assert.ok(
    m.updates[0].filters.some(([c, v]) => c === "total" && v === "19.99"),
    "update checks the total",
  );
  assert.equal(m.emailCalls.length, 1);
  assert.equal(m.notifs.length, 1);
  assert.equal(m.notifs[0].dedupeKey, "invoice_paid:7");
});

test("duplicate webhook on an already-paid invoice is a no-op", async () => {
  const m = fresh({ invoiceRows: [{ ...INV, status: "paid" }] });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "already_paid");
  assert.equal(m.updates.length, 0);
  assert.equal(m.emailCalls.length, 0);
});

test("authorized-only payment is not settled (captured event will settle it)", async () => {
  const m = fresh({ payment: { ...PAY, status: "authorized" } });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "not_captured");
  assert.equal(m.updates.length, 0);
});

test("underpaid payment goes to review, not paid, and the log carries ids only", async () => {
  const m = fresh({
    payment: { ...PAY, amount: 100 },
    order: { ...ORDER, amount: 100 },
  });
  const { result, logs } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "needs_review");
  assert.equal(m.updates.length, 0);
  assert.equal(m.emailCalls.length, 0);
  assert.ok(
    logs.some(
      (l) => l.includes("RAZORPAY_REVIEW") && l.includes("order_test_1"),
    ),
  );
  assert.ok(
    logs.every((l) => !/@|client|Test Client/i.test(l)),
    "review log has no customer data",
  );
});

test("currency mismatch goes to review", async () => {
  const m = fresh({ payment: { ...PAY, currency: "INR" } });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "needs_review");
  assert.equal(m.updates.length, 0);
});

test("payment for a different order goes to review", async () => {
  const m = fresh({ payment: { ...PAY, order_id: "order_other" } });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "needs_review");
  assert.equal(m.updates.length, 0);
});

test("invoice not found goes to review", async () => {
  const m = fresh({ invoiceRows: [] });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "needs_review");
  assert.equal(m.updates.length, 0);
});

test("two invoices match the reference: ambiguous, goes to review", async () => {
  const m = fresh({ invoiceRows: [INV, { ...INV, id: 8 }] });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "needs_review");
  assert.equal(m.updates.length, 0);
});

test("order with no invoice reference goes to review", async () => {
  fresh({ order: { ...ORDER, receipt: null, notes: {} } });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "needs_review");
});

test("legacy order (receipt = invoice number, notes []) still settles", async () => {
  const m = fresh({ order: { ...ORDER, notes: [] } });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "paid");
  assert.equal(m.updates.length, 1);
});

test("Razorpay unreachable throws so the caller returns 5xx and Razorpay retries", async () => {
  fresh({ razorpayDown: true });
  await assert.rejects(
    () => quiet(() => settleRazorpayPayment("order_test_1", "pay_test_1")),
    /razorpay unreachable|could not fetch/,
  );
});

test("database lookup error throws (transient, retry)", async () => {
  fresh({ lookupError: "connection reset" });
  await assert.rejects(
    () => quiet(() => settleRazorpayPayment("order_test_1", "pay_test_1")),
    /invoice lookup failed/,
  );
});

test("race: update matches no row and invoice is now paid -> already_paid", async () => {
  const m = fresh({ updateResult: [], nowRow: { status: "paid" } });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "already_paid");
  assert.equal(m.updates.length, 1);
  assert.equal(m.emailCalls.length, 0);
});

test("race: update matches no row and invoice still unpaid -> review, not paid", async () => {
  const m = fresh({ updateResult: [], nowRow: { status: "sent" } });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "needs_review");
  assert.equal(m.emailCalls.length, 0);
});

test("email provider down after marking paid: still paid, notification still written", async () => {
  const m = fresh({ emailFails: true });
  const { result } = await quiet(() =>
    settleRazorpayPayment("order_test_1", "pay_test_1"),
  );
  assert.equal(result, "paid");
  assert.equal(m.notifs.length, 1);
});
