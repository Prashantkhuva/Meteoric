import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDate, formatMoney, payLinks } from "../src/emails/money.ts";

test("rupees use Indian grouping, other currencies do not", () => {
  assert.equal(formatMoney(1250000, "INR"), "₹12,50,000.00");
  assert.equal(formatMoney("1200", "USD"), "$1,200.00");
  assert.equal(formatMoney(1200, "AED"), "AED 1,200.00");
  assert.equal(formatMoney(10, null), "$10.00");
});

test("dates follow the currency", () => {
  assert.equal(formatDate("2027-01-15T12:00:00Z", "INR"), "15 January 2027");
  assert.equal(formatDate("2027-01-15T12:00:00Z", "USD"), "January 15, 2027");
  assert.equal(formatDate(null, "INR"), null);
});

test("payment links carry the amount without commas", () => {
  const { wise, paypal } = payLinks(1200, "USD");
  assert.match(wise, /currency=USD&amount=1200\.00$/);
  assert.match(paypal, /\/1200\.00USD$/);
});
