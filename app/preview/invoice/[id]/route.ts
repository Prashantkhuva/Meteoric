import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo/config";
import { getCurrencySymbol } from "@/lib/utils";
import { filled } from "@/lib/pdf/doc-utils";
import fs from "fs";
import path from "path";

type InvoiceLineItem = {
  description: string;
  quantity: string | number;
  rate: string | number;
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const token = request.nextUrl.searchParams.get("token");

  const supabase = await createClient();
  if (!supabase) {
    return new Response("Service unavailable", { status: 500 });
  }

  let invoice;

  if (token) {
    const { data, error } = await supabase.rpc("get_invoice_with_client", {
      invoice_id: id,
      token,
    });
    if (error || !data) {
      return new Response("Not found", { status: 404 });
    }
    invoice = typeof data === "string" ? JSON.parse(data) : data;
  } else {
    const cookieStore = await cookies();
    const hasAuthCookie = cookieStore
      .getAll()
      .some((c) => c.name.startsWith("sb-"));
    if (!hasAuthCookie) {
      return new Response(null, {
        status: 302,
        headers: { Location: "/login?redirect=/preview/invoice/" + id },
      });
    }

    const { data, error } = await supabase
      .from("invoices")
      .select(
        "*, client:clients(name, email, company), bank_account:bank_accounts(*)",
      )
      .eq("id", id)
      .single();

    if (error || !data) {
      return new Response("Not found", { status: 404 });
    }
    invoice = data;
  }

  if (!invoice) {
    return new Response("Not found", { status: 404 });
  }

  const items: InvoiceLineItem[] = invoice.items || [];
  const subtotal = items.reduce(
    (s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0),
    0,
  );
  const tax = Number(invoice.tax) || 0;
  const total = Number(invoice.total) || subtotal + tax;
  const currency = getCurrencySymbol(invoice.currency);
  const notes = filled(invoice.notes);
  const terms = filled(invoice.terms);

  function fmt(d: string | null | undefined) {
    if (!d) return "";
    return new Date(d).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
  function itemAmount(item: { quantity: string | number; rate: string | number }) {
    return ((Number(item.quantity) || 0) * (Number(item.rate) || 0)).toFixed(2);
  }

  const statusClass =
    invoice.status === "overdue"
      ? "overdue"
      : invoice.status === "paid"
        ? "paid"
        : invoice.status === "sent"
          ? "sent"
          : "draft";
  const statusLabel =
    invoice.status === "overdue"
      ? "Overdue"
      : invoice.status === "paid"
        ? "Paid"
        : invoice.status === "sent"
          ? "Sent"
          : invoice.status === "draft"
            ? "Draft"
            : invoice.status;

  const ogUrl = `${SITE_URL}${DEFAULT_OG_IMAGE}`;
  let logoSrc = "";
  try {
    const logoBuf = fs.readFileSync(
      path.join(process.cwd(), "public", "pdf", "meteoric-mark-ink-sm.png"),
    );
    logoSrc = `data:image/png;base64,${logoBuf.toString("base64")}`;
  } catch {
    /* logo file not found, fall back to text */
  }

  // Real PDF (same design as the email attachment) instead of the browser print dialog.
  const pdfHref = token
    ? `/api/pdf/invoice/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`
    : `/api/documents/invoice/${encodeURIComponent(id)}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Invoice ${invoice.invoice_number} — Meteoric</title>
<meta property="og:title" content="Invoice ${invoice.invoice_number} — Meteoric" />
<meta property="og:description" content="Invoice for ${esc(invoice.client?.name || "—")} — ${currency}${total.toFixed(2)} due ${invoice.due_date ? fmt(invoice.due_date) : "—"}" />
<meta property="og:image" content="${ogUrl}" />
<meta property="og:image:width" content="1635" />
<meta property="og:image:height" content="962" />
<meta property="og:type" content="website" />
<meta name="twitter:card" content="summary_large_image" />
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:ital@1&display=swap');
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: #f3f3f1; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; color: #17150f; }
.toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; max-width: 800px; margin-left: auto; margin-right: auto; }
.toolbar a.back { color: #6b7280; text-decoration: none; font-size: 13px; font-weight: 500; transition: color 0.2s; }
.toolbar a.back:hover { color: #17150f; }
.print-btn { background: #17150f; text-decoration: none; color: #ffffff; border: none; padding: 10px 20px; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: all 0.2s; border-radius: 6px; }
.print-btn:hover { background: #374151; }
.invoice { max-width: 800px; margin: 0 auto; background: #f6f2ea; padding: 48px 56px 40px; box-shadow: 0 20px 44px rgba(0,0,0,.12); color: #17150f; container-type: inline-size; }
.header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; }
.brand { display: flex; align-items: center; }
.brand-logo { height: 36px; width: auto; }
.meta { text-align: right; }
.meta .number { font-size: 18px; font-weight: 700; color: #17150f; }
.status-badge { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 9999px; margin-top: 10px; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; border: 1px solid; }
.status-badge .dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; }
.status-badge.draft { background: #f9fafb; border-color: #e5e7eb; color: #9ca3af; }
.status-badge.draft .dot { background: #9ca3af; }
.status-badge.sent { background: #f3ece0; border-color: #e0d2bb; color: #9a7748; }
.status-badge.sent .dot { background: #9a7748; }
.status-badge.paid { background: #f0fdf4; border-color: #bbf7d0; color: #16a34a; }
.status-badge.paid .dot { background: #16a34a; }
.status-badge.overdue { background: #fef2f2; border-color: #fecaca; color: #dc2626; }
.status-badge.overdue .dot { background: #dc2626; }
.meta .dates { font-size: 13px; color: #17150f; margin-top: 8px; line-height: 1.6; }
.meta .dates .paid { color: #16a34a; font-weight: 600; }
.parties { display: flex; justify-content: space-between; margin-bottom: 48px; gap: 40px; }
.from h3, .to h3 { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #9a7748; margin-bottom: 6px; }
.from p, .to p { font-size: 13px; line-height: 1.55; color: #17150f; }
.from .name, .to .name { font-weight: 600; color: #17150f; }
.to { text-align: right; }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; margin-bottom: 32px; }
thead th { text-align: left; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #6f685c; padding-bottom: 10px; border-bottom: 1px solid #17150f; }
thead th:not(:first-child) { text-align: right; }
tbody td { padding: 12px 0; font-size: 13px; color: #17150f; border-bottom: 1px solid #d9d1c2; }
tbody td:not(:first-child) { text-align: right; }
tbody td:first-child { color: #17150f; font-weight: 500; }
.totals { margin-left: auto; width: 280px; }
.totals .row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; color: #17150f; text-transform: uppercase; }
.totals .row.total { padding: 12px 0 0; margin-top: 4px; font-size: 15px; font-weight: 700; color: #17150f; }
.footer { margin-top: 36px; }
.footer h4 { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #9a7748; margin-bottom: 4px; }
.footer p { font-size: 13px; color: #17150f; white-space: pre-wrap; margin-bottom: 16px; }
.display { margin-top: 56px; padding-top: 12px; border-top: 1px solid #17150f; display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; font-family: 'Playfair Display', Georgia, serif; font-style: italic; font-weight: 400; color: #17150f; }
.display .word { font-size: calc(100cqw / 6); line-height: 1; }
.display .num { font-family: 'Inter', sans-serif; font-style: normal; font-size: 13px; color: #6f685c; }
@media (max-width: 639px) {
  body { padding: 16px 10px; }
  .toolbar { gap: 8px; }
  .toolbar a { white-space: nowrap; }
  .print-btn { padding: 10px 16px; white-space: nowrap; }
  .invoice { padding: 24px 16px; }
  .header { flex-direction: column; gap: 12px; margin-bottom: 32px; padding-bottom: 24px; }
  .brand-logo { height: 28px; }
  .meta { text-align: left; }
  .meta .number { font-size: 20px; }
  .parties { flex-direction: column; gap: 20px; margin-bottom: 32px; }
  .to { text-align: left; }
  .footer { margin-top: 32px; padding-top: 24px; }
}
@media print {
  body { background: #ffffff; padding: 0; }
  .toolbar { display: none !important; }
  .invoice { border: none; box-shadow: none; padding: 40px 48px; }
  @page { margin: 20mm 15mm; }
}
</style>
</head>
<body>
<div class="toolbar">
  ${token ? "<span></span>" : '<a class="back" href="/admin/invoices">&larr; Back to Invoices</a>'}
  <a class="print-btn" href="${pdfHref}" target="_blank" rel="noopener">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
    Download PDF
  </a>
</div>

<div class="invoice">
  <div class="header">
    <div class="brand">
      ${logoSrc ? '<img class="brand-logo" src="' + logoSrc + '" alt="Meteoric" />' : '<span class="brand-logo" style="font-size:28px;font-weight:600;color:#111827"><span style="font-family:\'Playfair Display\',serif;font-style:normal">meteor</span><span style="font-family:Inter,system-ui,sans-serif">ic</span></span>'}
    </div>
    <div class="meta">
      <p class="number">${invoice.invoice_number}</p>
      <span class="status-badge ${statusClass || "draft"}"><span class="dot"></span>${statusLabel}</span>
      <div class="dates">
        ${invoice.created_at ? "<p>Issued: " + fmt(invoice.created_at) + "</p>" : ""}
        ${invoice.due_date ? "<p>Due: " + fmt(invoice.due_date) + "</p>" : ""}
        ${invoice.paid_at ? '<p class="paid">Paid: ' + fmt(invoice.paid_at) + "</p>" : ""}
      </div>
    </div>
  </div>

  <div class="parties">
    <div class="from">
      <h3>From</h3>
      <p class="name">Meteoric</p>
      <p>contact@withmeteoric.com</p>
    </div>
    <div class="to">
      <h3>To</h3>
      ${invoice.client ? "<p class='name'>" + esc(invoice.client.name) + "</p>" + (invoice.client.company && invoice.client.company !== invoice.client.name ? "<p>" + esc(invoice.client.company) + "</p>" : "") + (invoice.client.email ? "<p>" + esc(invoice.client.email) + "</p>" : "") : "<p>&mdash;</p>"}
    </div>
  </div>

  ${
    items.length > 0
      ? `
  <div class="table-wrap"><table>
    <thead>
      <tr>
        <th style="width:auto">Description</th>
        <th style="width:64px">Qty</th>
        <th style="width:96px">Rate</th>
        <th style="width:112px">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${items
        .map(function (item) {
          return (
            "<tr><td>" +
            esc(item.description) +
            "</td><td>" +
            item.quantity +
            "</td><td>" +
            currency +
            Number(item.rate).toFixed(2) +
            "</td><td>" +
            currency +
            itemAmount(item) +
            "</td></tr>"
          );
        })
        .join("")}
    </tbody>
  </table></div>
  `
      : ""
  }

  <div class="totals">
    <div class="row"><span>Subtotal</span><span>${currency}${subtotal.toFixed(2)}</span></div>
    ${tax > 0 ? '<div class="row"><span>Tax</span><span>' + currency + tax.toFixed(2) + "</span></div>" : ""}
    <div class="row total"><span>Total</span><span>${currency}${total.toFixed(2)}</span></div>
  </div>

  ${
    notes || terms
      ? `
  <div class="footer">
    ${notes ? "<h4>Notes</h4><p>" + esc(notes) + "</p>" : ""}
    ${terms ? "<h4>Terms & Conditions</h4><p>" + esc(terms) + "</p>" : ""}
  </div>
  `
      : ""
  }
  <div class="display"><span class="word">Invoice</span><span class="num">No. ${esc(String(invoice.invoice_number).replace(/^[A-Za-z]+-/, ""))}</span></div>
</div>
</body>
</html>`;

  function esc(s: string) {
    if (typeof s !== "string") return s;
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
