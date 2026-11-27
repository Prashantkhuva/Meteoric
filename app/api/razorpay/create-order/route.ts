import { NextResponse } from "next/server";
import { createRazorpayOrder, isRazorpayConfigured } from "@/lib/razorpay";
import { assertCan } from "@/lib/admin-permissions";
import { createServiceClient } from "@/lib/supabase/service";
import { toMinorUnits } from "@/lib/razorpay-settle-rules";
import type { NextRequest } from "next/server";

// Admin-only (session cookie or Bearer token). Amount, currency and invoice are
// read from the database: the request only names the invoice (invoice_id, or
// receipt = invoice number for the shipped mobile app). Any client-sent
// amount/currency is ignored.
export async function POST(request: NextRequest): Promise<Response> {
  if (!isRazorpayConfigured()) {
    return NextResponse.json({ error: "Razorpay not configured — check env vars" }, { status: 500 });
  }

  const denied = await assertCan("write");
  if (denied) return NextResponse.json({ error: denied.error }, { status: denied.status });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const invoiceId = Number(body?.invoice_id);
  const receipt = typeof body?.receipt === "string" ? body.receipt.trim() : "";
  if (!(Number.isInteger(invoiceId) && invoiceId > 0) && !receipt) {
    return NextResponse.json({ error: "invoice_id or receipt required" }, { status: 400 });
  }

  const supabase = createServiceClient();
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 500 });

  const query = supabase.from("invoices").select("id, invoice_number, status, total, currency");
  const { data: rows, error } =
    Number.isInteger(invoiceId) && invoiceId > 0
      ? await query.eq("id", invoiceId).limit(2)
      : await query.eq("invoice_number", receipt).limit(2);
  if (error) return NextResponse.json({ error: "Invoice lookup failed" }, { status: 500 });
  if (!rows || rows.length !== 1) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  const invoice = rows[0];

  if (invoice.status === "paid" || invoice.status === "cancelled") {
    return NextResponse.json({ error: `Invoice is ${invoice.status}` }, { status: 409 });
  }
  if (toMinorUnits(invoice.total) < 100) {
    return NextResponse.json({ error: "Minimum amount is 1.00" }, { status: 400 });
  }

  const result = await createRazorpayOrder({
    amount: Number(invoice.total),
    currency: invoice.currency || "USD",
    receipt: invoice.invoice_number,
    notes: { invoice_id: String(invoice.id), invoice_number: invoice.invoice_number },
  });

  if (result?.error) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  return NextResponse.json({
    order_id: result.id,
    amount: result.amount,
    currency: result.currency,
  });
}
