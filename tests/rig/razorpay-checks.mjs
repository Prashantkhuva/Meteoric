// Razorpay payment-path checks against the real Next routes with a SIMULATED Razorpay API (see redirect.cjs).
// The hosted checkout UI is not exercised here.
import crypto from "node:crypto";
import fs from "node:fs";

const LOG = "tests/rig/.web.log";
const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");

export async function run({ check, mock, sleep, WEB, MOCK }) {
  console.log("\n## Razorpay (real routes, simulated Razorpay API)");
  await mock.reset();
  const inv = (n, o = {}) => ({ invoice_number: n, status: "sent", total: 500, currency: "INR", client_id: 1, ...o });
  await mock.seed({
    clients: [{ name: "Rig Client", email: "client@test.invalid", phone: "+91 90000 00000" }],
    invoices: [inv("INV-T1"), inv("INV-T2"), inv("INV-T3"), inv("INV-T4", { status: "cancelled" }), inv("INV-T5"), inv("INV-DUP"), inv("INV-DUP"), inv("INV-USD", { total: 10, currency: "USD" }), inv("INV-T9", { status: "paid" }), inv("INV-T10"), inv("INV-T11")],
  });
  const state = () => mock.state();
  const invoice = async (id) => (await state()).db.invoices.find((x) => x.id === id);
  const mails = async () => (await state()).mails.filter((m) => String(m.to).includes("client@test.invalid")).length;
  const reviewLog = () => fs.readFileSync(LOG, "utf8").split("\n").filter((l) => l.includes("[RAZORPAY_REVIEW]"));
  const reviewsSince = (n) => reviewLog().slice(n).map((l) => (l.match(/reason=(.*)$/) || [])[1]);

  const api = (path, init = {}) => fetch(WEB + path, init);
  const createOrder = (token, body) => api("/api/razorpay/create-order", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const webhookBody = (payId, orderId, event = "payment.captured") => JSON.stringify({ event, payload: { payment: { entity: { id: payId, order_id: orderId } } } });
  const webhook = (payId, orderId, sig, event) => { const b = webhookBody(payId, orderId, event); return api("/api/webhooks/razorpay", { method: "POST", headers: { "x-razorpay-signature": sig ?? hmac("whsec_rig", b) }, body: b }); };
  const verify = (orderId, payId, sig) => api("/api/razorpay/verify-payment", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: sig ?? hmac("rig-secret", `${orderId}|${payId}`), invoice_id: 2 }) });
  const directOrder = (o) => fetch(MOCK + "/razorpay/v1/orders", { method: "POST", body: JSON.stringify(o) }).then((r) => r.json());
  const pay = (order_id, extra = {}) => fetch(MOCK + "/__rzp/pay", { method: "POST", body: JSON.stringify({ order_id, ...extra }) }).then((r) => r.json());
  const patchInvoice = (id, body) => fetch(MOCK + `/rest/v1/invoices?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(body), headers: { prefer: "return=minimal" } });

  // ---- create-order access + server-side amount ----
  check("F1 create-order: no login -> 401", (await createOrder(null, { receipt: "INV-T1" })).status === 401);
  check("F1 create-order: signed-in user without a role -> 403", (await createOrder("tok-nobody", { receipt: "INV-T1" })).status === 403);
  check("F1 create-order: speaker -> 403", (await createOrder("tok-speaker", { receipt: "INV-T1" })).status === 403);
  let r = await createOrder("tok-admin", { receipt: "INV-T1", amount: 1, currency: "USD" });
  const o1 = await r.json();
  const order1 = (await state()).rzp.orders[o1.order_id];
  check("F2 create-order: admin OK; client-sent amount/currency ignored (Rs 500 INR from DB)", r.status === 200 && order1?.amount === 50000 && order1?.currency === "INR", `amount=${order1?.amount} ${order1?.currency}`);
  check("F2 order is bound to the invoice server-side (notes.invoice_id + receipt)", order1?.notes?.invoice_id === "1" && order1?.receipt === "INV-T1");
  check(
    "F3 create-order: cancelled -> 409, already paid -> 409, unknown -> 404, no ref -> 400",
    (await createOrder("tok-admin", { receipt: "INV-T4" })).status === 409 &&
      (await createOrder("tok-admin", { receipt: "INV-T9" })).status === 409 &&
      (await createOrder("tok-admin", { receipt: "NOPE" })).status === 404 &&
      (await createOrder("tok-admin", {})).status === 400,
  );
  check("F3 create-order: ambiguous invoice number -> 404 (no order created)", (await createOrder("tok-admin", { receipt: "INV-DUP" })).status === 404);

  // ---- signatures / invalid requests ----
  check("F4 webhook: bad signature -> 401, missing -> 401", (await webhook("p", "o", "deadbeef")).status === 401 && (await api("/api/webhooks/razorpay", { method: "POST", body: "{}" })).status === 401);
  check("F4 webhook: signed non-captured event ignored (200)", (await webhook("p", "o", undefined, "payment.failed")).status === 200);
  check("F4 webhook: captured event for a payment Razorpay does not know -> 500 so Razorpay retries", (await webhook("pay_unknown", o1.order_id)).status === 500);
  check(
    "F5 verify-payment: bad signature -> 400, missing fields -> 400",
    (await verify("o", "p", "bad")).status === 400 && (await api("/api/razorpay/verify-payment", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status === 400,
  );
  check("F5 verify-payment: valid signature but order unknown -> 500 (retryable), nothing marked paid", (await verify("order_nope", "pay_nope")).status === 500 && (await invoice(2)).status === "sent");

  // ---- success + race + replay ----
  const p1 = await pay(o1.order_id);
  const before = await mails();
  const [w, v] = await Promise.all([webhook(p1.id, o1.order_id), verify(o1.order_id, p1.id)]);
  await sleep(800);
  const s1 = await state();
  check("F6 success: webhook and verify-payment racing -> invoice paid, both answer OK", (await invoice(1)).status === "paid" && w.status === 200 && v.status === 200, `webhook=${w.status} verify=${v.status}`);
  const emails = (await mails()) - before;
  const payNotifs = s1.db.notifications.filter((n) => /payment/i.test(JSON.stringify(n))).length;
  check("F6 exactly ONE confirmation email and ONE payment notification despite the race", emails === 1 && payNotifs === 1, `emails=${emails} notifications=${payNotifs}`);
  const m0 = await mails(), n0 = (await state()).db.notifications.length;
  for (let i = 0; i < 3; i++) await webhook(p1.id, o1.order_id);
  await verify(o1.order_id, p1.id);
  await sleep(400);
  check("F7 replay: 3 more webhooks + verify -> no extra email, no extra notification", (await mails()) === m0 && (await state()).db.notifications.length === n0);

  // ---- mismatches (must NOT mark paid) ----
  let l0 = reviewLog().length;
  const small = await directOrder({ amount: 100, currency: "INR", receipt: "INV-T2" });
  const ps = await pay(small.id);
  const ws = await webhook(ps.id, small.id);
  check("F8 Rs 1 order for a Rs 500 invoice (the original exploit): stays unpaid, webhook 200, logged", (await invoice(2)).status === "sent" && ws.status === 200 && reviewsSince(l0).includes("amount_mismatch"), `reasons=${reviewsSince(l0)}`);
  const vs = await verify(small.id, ps.id);
  check("F8 same order through verify-payment (attacker also sends invoice_id) -> not paid, 409", (await invoice(2)).status === "sent" && vs.status === 409);

  l0 = reviewLog().length;
  const usd = await directOrder({ amount: 50000, currency: "USD", receipt: "INV-T2", notes: { invoice_id: "2" } });
  await webhook((await pay(usd.id)).id, usd.id);
  check("F9 currency mismatch (USD payment on INR invoice): not paid, logged", (await invoice(2)).status === "sent" && reviewsSince(l0).includes("currency_mismatch"));

  const inv11 = await (await createOrder("tok-admin", { invoice_id: 11 })).json();
  await patchInvoice(11, { total: 600 });
  l0 = reviewLog().length;
  await webhook((await pay(inv11.order_id)).id, inv11.order_id);
  check("F10 invoice total edited after the order was created: not paid, logged", (await invoice(11)).status === "sent" && reviewsSince(l0).includes("amount_mismatch"));

  const inv5 = await (await createOrder("tok-admin", { invoice_id: 5 })).json();
  await patchInvoice(5, { status: "cancelled" });
  l0 = reviewLog().length;
  await webhook((await pay(inv5.order_id)).id, inv5.order_id);
  check("F11 invoice cancelled after payment started: not marked paid, logged", (await invoice(5)).status === "cancelled" && reviewsSince(l0).includes("invoice_cancelled"));

  const dup = await directOrder({ amount: 50000, currency: "INR", receipt: "INV-DUP" });
  l0 = reviewLog().length;
  await webhook((await pay(dup.id)).id, dup.id);
  check("F12 ambiguous receipt (two invoices share a number): not paid, logged", (await invoice(6)).status === "sent" && (await invoice(7)).status === "sent" && reviewsSince(l0).some((x) => /ambiguous/.test(x)));

  // ---- older orders, authorized-only, manual ----
  const legacy = await directOrder({ amount: 50000, currency: "INR", receipt: "INV-T3" });
  await webhook((await pay(legacy.id)).id, legacy.id);
  check("F13 older order (no notes, receipt = invoice number, exact amount): settles", (await invoice(3)).status === "paid");

  const auth = await (await createOrder("tok-admin", { invoice_id: 10 })).json();
  const pa = await pay(auth.order_id, { status: "authorized" });
  const va = await verify(auth.order_id, pa.id);
  const vaj = await va.json();
  check("F14 authorized-only payment: verify-payment valid but not settled; invoice unpaid", va.status === 200 && vaj.settled === false && (await invoice(10)).status === "sent");
  const cap = await pay(auth.order_id);
  await webhook(cap.id, auth.order_id);
  check("F14 after capture the webhook settles it", (await invoice(10)).status === "paid");

  const m1 = await mails();
  const manual = await directOrder({ amount: 50000, currency: "INR", receipt: "INV-T9", notes: { invoice_id: "9" } });
  const wm = await webhook((await pay(manual.id)).id, manual.id);
  await sleep(300);
  check("F15 invoice already marked paid manually, Razorpay event arrives later: no change, no email", wm.status === 200 && (await invoice(9)).status === "paid" && (await mails()) === m1);

  check("F16 hosted Razorpay checkout UI (real card/UPI popup)", null, "NOT RUN: the Razorpay test credentials in .env were rejected (HTTP 401), so the live test API and hosted checkout could not be used");
}
