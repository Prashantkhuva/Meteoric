import { createServiceClient } from "@/lib/supabase/service";
import { fetchRazorpayOrder, fetchRazorpayPayment } from "@/lib/razorpay";
import { sendPaymentConfirmation } from "@/lib/email/email";
import { createNotification, NOTIFICATION_TYPES } from "@/lib/notifications";
import {
  evaluateSettlement,
  resolveInvoiceRef,
  type InvoiceRow,
  type RzpOrder,
  type RzpPayment,
} from "@/lib/razorpay-settle-rules";

export type SettleOutcome =
  | "paid" // this call moved the invoice to paid
  | "already_paid" // duplicate event / paid manually: nothing to do
  | "not_captured" // payment authorized only; the captured webhook will settle it
  | "needs_review"; // mismatch or unknown invoice: NOT marked paid, a human must look

/**
 * Single place that marks an invoice paid from Razorpay. Both the webhook and
 * /verify-payment call it. Everything is re-derived server-side from Razorpay's
 * own records: nothing from the request body decides which invoice or amount.
 *
 * Throws on transient failures (Razorpay/Supabase unreachable) so callers can
 * return 5xx and let Razorpay retry. Returns "needs_review" for permanent
 * problems (retrying cannot fix them).
 */
export async function settleRazorpayPayment(
  orderId: string,
  paymentId: string,
): Promise<SettleOutcome> {
  const supabase = createServiceClient();
  if (!supabase) throw new Error("supabase not configured");

  const order = (await fetchRazorpayOrder(orderId)) as RzpOrder | null;
  const payment = (await fetchRazorpayPayment(paymentId)) as RzpPayment | null;
  if (!order || !payment)
    throw new Error("could not fetch order/payment from Razorpay");

  const ref = resolveInvoiceRef(order);
  if (!ref) return review(orderId, "order has no invoice reference");

  const query = supabase
    .from("invoices")
    .select("id, invoice_number, status, total, currency");
  const { data: rows, error } =
    ref.by === "id"
      ? await query.eq("id", ref.id).limit(2)
      : await query.eq("invoice_number", ref.number).limit(2);
  if (error) throw new Error(`invoice lookup failed: ${error.message}`);
  if (!rows || rows.length !== 1) {
    return review(
      orderId,
      rows && rows.length > 1
        ? "ambiguous invoice reference"
        : "invoice not found",
    );
  }
  const invoice = rows[0] as InvoiceRow;

  const decision = evaluateSettlement({ order, payment, invoice });
  if (!decision.ok) {
    if (decision.reason === "already_paid") return "already_paid";
    if (decision.reason === "not_captured") return "not_captured";
    return review(orderId, decision.reason, invoice.id);
  }

  const paidAt = new Date().toISOString();
  // Atomic: only flips if still unpaid/uncancelled AND total unchanged since we
  // validated the amount. A duplicate/racing call updates zero rows.
  const { data: updated, error: updErr } = await supabase
    .from("invoices")
    .update({ status: "paid", paid_at: paidAt })
    .eq("id", invoice.id)
    .eq("total", invoice.total)
    .not("status", "in", "(paid,cancelled)")
    .select("id")
    .maybeSingle();
  if (updErr) throw new Error(`invoice update failed: ${updErr.message}`);
  if (!updated) {
    const { data: now } = await supabase
      .from("invoices")
      .select("status")
      .eq("id", invoice.id)
      .maybeSingle();
    return now?.status === "paid"
      ? "already_paid"
      : review(orderId, "invoice changed during settlement", invoice.id);
  }

  const { data: full } = await supabase
    .from("invoices")
    .select(
      "*, client:clients(name, email, phone), bank_account:bank_accounts(*)",
    )
    .eq("id", invoice.id)
    .single();

  if (full?.client?.email) {
    try {
      await sendPaymentConfirmation({ ...full, paid_at: paidAt }, full.client);
    } catch (err) {
      console.error(
        "[razorpay:settle] confirmation email failed:",
        (err as Error).message,
      );
    }
  }

  await createNotification({
    type: NOTIFICATION_TYPES.PAYMENT_RECEIVED,
    title: `Payment received · ${full?.invoice_number || invoice.invoice_number}`,
    body:
      full?.total != null
        ? `${full.currency || "USD"} ${Number(full.total).toFixed(2)}${full?.client?.name ? ` — ${full.client.name}` : ""}`
        : null,
    entityType: "invoice",
    entityId: invoice.id,
    dedupeKey: `invoice_paid:${invoice.id}`,
  });

  console.log(
    `[razorpay:settle] invoice ${invoice.id} marked paid (payment ${paymentId})`,
  );
  return "paid";
}

// Logs ids only (no customer data). Grep logs for "RAZORPAY_REVIEW".
function review(
  orderId: string,
  why: string,
  invoiceId?: number,
): SettleOutcome {
  console.error(
    `[RAZORPAY_REVIEW] order=${orderId} invoice=${invoiceId ?? "?"} reason=${why}`,
  );
  return "needs_review";
}
