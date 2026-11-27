import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateSettlement,
  resolveInvoiceRef,
  toMinorUnits,
} from "../src/lib/razorpay-settle-rules.ts";

const invoice = { id: 7, invoice_number: "INV-0007", status: "sent", total: "1500.50", currency: "INR" };
const order = { id: "order_A", amount: 150050, currency: "INR", receipt: "INV-0007", notes: { invoice_id: "7" } };
const payment = { id: "pay_A", order_id: "order_A", amount: 150050, currency: "INR", status: "captured" };
const run = (o = {}, p = {}, i = {}) =>
  evaluateSettlement({ order: { ...order, ...o }, payment: { ...payment, ...p }, invoice: { ...invoice, ...i } });

test("valid payment is accepted", () => assert.deepEqual(run(), { ok: true }));
test("float totals round to exact paise", () => assert.equal(toMinorUnits("19.99"), 1999));

test("underpaid order is rejected (Rs 1 against a big invoice)", () => {
  assert.equal(run({ amount: 100 }, { amount: 100 }).reason, "amount_mismatch");
});
test("order amount ok but payment amount differs is rejected", () => {
  assert.equal(run({}, { amount: 100 }).reason, "amount_mismatch");
});
test("currency mismatch rejected", () => {
  assert.equal(run({ currency: "USD" }, { currency: "USD" }).reason, "currency_mismatch");
  assert.equal(run({}, {}, { currency: "USD" }).reason, "currency_mismatch");
});
test("authorized-only payment is not settled", () => {
  assert.equal(run({}, { status: "authorized" }).reason, "not_captured");
});
test("payment for a different order is rejected", () => {
  assert.equal(run({}, { order_id: "order_B" }).reason, "payment_order_mismatch");
});
test("duplicate event on paid invoice is a no-op", () => {
  assert.equal(run({}, {}, { status: "paid" }).reason, "already_paid");
});
test("cancelled invoice is not settled", () => {
  assert.equal(run({}, {}, { status: "cancelled" }).reason, "invoice_cancelled");
});
test("zero / garbage invoice total rejected", () => {
  assert.equal(run({ amount: 0 }, { amount: 0 }, { total: 0 }).reason, "amount_mismatch");
  assert.equal(run({}, {}, { total: "abc" }).reason, "amount_mismatch");
});

test("invoice ref: notes.invoice_id wins over receipt", () => {
  assert.deepEqual(resolveInvoiceRef({ ...order, receipt: "INV-9999" }), { by: "id", id: 7 });
});
test("invoice ref: falls back to receipt (legacy orders, notes is [])", () => {
  assert.deepEqual(resolveInvoiceRef({ ...order, notes: [] }), { by: "number", number: "INV-0007" });
});
test("invoice ref: bad notes id ignored, nothing -> null", () => {
  assert.deepEqual(resolveInvoiceRef({ ...order, notes: { invoice_id: "x" }, receipt: null }), null);
  assert.deepEqual(resolveInvoiceRef({ ...order, notes: { invoice_id: "-3" }, receipt: "R" }), { by: "number", number: "R" });
});
