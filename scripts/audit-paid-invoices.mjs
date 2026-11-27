// READ-ONLY audit: compare invoices marked "paid" in the DB against Razorpay.
//
//   node --env-file=.env.local scripts/audit-paid-invoices.mjs            (all paid invoices)
//   node --env-file=.env.local scripts/audit-paid-invoices.mjs --since 2026-09-01
//
// Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_RAZORPAY_KEY_ID,
// RAZORPAY_KEY_SECRET. Only SELECTs and GETs. Prints invoice numbers/ids and amounts only
// (no names, emails or phones). Use a Razorpay TEST key against test data, live key for live.
//
// Verdicts:
//   OK              captured Razorpay payment(s) match the invoice total + currency
//   NO_RAZORPAY     no Razorpay order found: expected for bank/Wise/PayPal/manual payments
//                   (confirm against your bank). Suspicious only if you never received money.
//   UNDERPAID       Razorpay captured less than the invoice total  <- investigate first
//   CURRENCY        captured in a different currency than the invoice
//   OVERPAID        captured more than the invoice total

const { NEXT_PUBLIC_SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: SK, NEXT_PUBLIC_RAZORPAY_KEY_ID: RK, RAZORPAY_KEY_SECRET: RS } =
  process.env;
if (!SB || !SK || !RK || !RS) {
  console.error("Missing env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET");
  process.exit(1);
}
const sinceIdx = process.argv.indexOf("--since");
const since = sinceIdx > -1 ? process.argv[sinceIdx + 1] : null;

const rz = async (path) => {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    headers: { Authorization: "Basic " + Buffer.from(`${RK}:${RS}`).toString("base64") },
  });
  if (!res.ok) throw new Error(`Razorpay ${path} -> ${res.status}`);
  return res.json();
};

let url = `${SB}/rest/v1/invoices?select=id,invoice_number,total,currency,paid_at&status=eq.paid&order=id.asc`;
if (since) url += `&paid_at=gte.${encodeURIComponent(since)}`;
const sbRes = await fetch(url, { headers: { apikey: SK, Authorization: `Bearer ${SK}` } });
if (!sbRes.ok) throw new Error(`Supabase -> ${sbRes.status}`);
const invoices = await sbRes.json();

const rows = [];
for (const inv of invoices) {
  const expected = Math.round(Number(inv.total) * 100);
  const cur = (inv.currency || "USD").toUpperCase();
  let verdict = "NO_RAZORPAY";
  let captured = 0;
  const orders = (await rz(`/orders?receipt=${encodeURIComponent(inv.invoice_number)}&count=100`)).items || [];
  let seenOther = null;
  for (const o of orders) {
    const pays = (await rz(`/orders/${o.id}/payments`)).items || [];
    for (const p of pays) {
      if (p.status !== "captured") continue;
      if ((p.currency || "").toUpperCase() !== cur) seenOther = p.currency;
      else captured += p.amount - (p.amount_refunded || 0);
    }
  }
  if (orders.length) {
    if (seenOther && captured === 0) verdict = "CURRENCY";
    else if (captured === 0) verdict = "NO_RAZORPAY";
    else if (captured < expected) verdict = "UNDERPAID";
    else if (captured > expected) verdict = "OVERPAID";
    else verdict = "OK";
  }
  rows.push({ id: inv.id, invoice: inv.invoice_number, paid_at: String(inv.paid_at || "").slice(0, 10), db_total: `${cur} ${(expected / 100).toFixed(2)}`, rzp_captured: orders.length ? (captured / 100).toFixed(2) : "-", verdict });
}
console.table(rows);
const bad = rows.filter((r) => ["UNDERPAID", "CURRENCY", "OVERPAID"].includes(r.verdict));
console.log(`${rows.length} paid invoices checked, ${bad.length} need review.`);
