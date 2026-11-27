// Signature checks for Razorpay webhook and payment callbacks. Test secrets only.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { register } from "node:module";

register("./mocks/hooks.mjs", import.meta.url);
process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_only";
process.env.RAZORPAY_KEY_SECRET = "key_test_only";
const { verifyRazorpayWebhook, verifyRazorpayPayment } =
  await import("../src/lib/razorpay.ts");

const hmac = (secret, data) =>
  crypto.createHmac("sha256", secret).update(data).digest("hex");
const BODY = JSON.stringify({
  event: "payment.captured",
  payload: { payment: { entity: { id: "pay_test_1" } } },
});

test("webhook: correct HMAC over the raw body is accepted", () => {
  assert.equal(
    verifyRazorpayWebhook(BODY, hmac("whsec_test_only", BODY)),
    true,
  );
});

test("webhook: body changed after signing is rejected", () => {
  const sig = hmac("whsec_test_only", BODY);
  assert.equal(
    verifyRazorpayWebhook(BODY.replace("captured", "failed"), sig),
    false,
  );
});

test("webhook: wrong secret, missing or empty signature are rejected", () => {
  assert.equal(verifyRazorpayWebhook(BODY, hmac("other_secret", BODY)), false);
  assert.equal(verifyRazorpayWebhook(BODY, null), false);
  assert.equal(verifyRazorpayWebhook(BODY, ""), false);
  assert.equal(
    verifyRazorpayWebhook(null, hmac("whsec_test_only", BODY)),
    false,
  );
});

test("webhook: signature of a different length does not throw", () => {
  assert.equal(verifyRazorpayWebhook(BODY, "short"), false);
});

test("payment callback: HMAC of order_id|payment_id with the key secret is accepted", () => {
  const sig = hmac("key_test_only", "order_test_1|pay_test_1");
  assert.equal(
    verifyRazorpayPayment({
      order_id: "order_test_1",
      payment_id: "pay_test_1",
      signature: sig,
    }),
    true,
  );
});

test("payment callback: swapped ids or wrong secret are rejected", () => {
  const sig = hmac("key_test_only", "order_test_1|pay_test_1");
  assert.equal(
    verifyRazorpayPayment({
      order_id: "pay_test_1",
      payment_id: "order_test_1",
      signature: sig,
    }),
    false,
  );
  assert.equal(
    verifyRazorpayPayment({
      order_id: "order_test_1",
      payment_id: "pay_test_1",
      signature: hmac("nope", "order_test_1|pay_test_1"),
    }),
    false,
  );
  assert.equal(
    verifyRazorpayPayment({
      order_id: "order_test_1",
      payment_id: "pay_test_1",
      signature: "x",
    }),
    false,
  );
});
