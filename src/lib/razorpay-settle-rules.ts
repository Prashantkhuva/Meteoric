// Pure decision rules for marking an invoice paid from a Razorpay payment.
// No imports on purpose: unit-tested directly with `node --test`.

export type RzpOrder = {
  id: string;
  amount: number;
  currency: string;
  receipt?: string | null;
  // Razorpay returns [] (not {}) when an order has no notes.
  notes?: Record<string, unknown> | unknown[] | null;
};

export type RzpPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
};

export type InvoiceRow = {
  id: number;
  invoice_number: string;
  status: string;
  total: number | string;
  currency?: string | null;
};

export type InvoiceRef =
  | { by: "id"; id: number }
  | { by: "number"; number: string };

export type Decision =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "payment_order_mismatch"
        | "not_captured"
        | "already_paid"
        | "invoice_cancelled"
        | "currency_mismatch"
        | "amount_mismatch";
    };

/** Amount in minor units (paise/cents), as Razorpay expects. */
export function toMinorUnits(total: number | string): number {
  return Math.round(Number(total) * 100);
}

/**
 * Which invoice does this order belong to?
 * Orders our server creates carry notes.invoice_id (tamper-proof: only our
 * server holds the Razorpay secret). Older orders only have receipt =
 * invoice_number, so fall back to that.
 */
export function resolveInvoiceRef(order: RzpOrder): InvoiceRef | null {
  const notes = order.notes;
  if (notes && !Array.isArray(notes)) {
    const raw = notes.invoice_id;
    const id = Number(raw);
    if (
      raw !== undefined &&
      raw !== null &&
      raw !== "" &&
      Number.isInteger(id) &&
      id > 0
    ) {
      return { by: "id", id };
    }
  }
  const receipt = typeof order.receipt === "string" ? order.receipt.trim() : "";
  return receipt ? { by: "number", number: receipt } : null;
}

export function evaluateSettlement(args: {
  order: RzpOrder;
  payment: RzpPayment;
  invoice: InvoiceRow;
}): Decision {
  const { order, payment, invoice } = args;

  if (payment.order_id !== order.id)
    return { ok: false, reason: "payment_order_mismatch" };
  if (payment.status !== "captured")
    return { ok: false, reason: "not_captured" };
  if (invoice.status === "paid") return { ok: false, reason: "already_paid" };
  if (invoice.status === "cancelled")
    return { ok: false, reason: "invoice_cancelled" };

  const invoiceCurrency = (invoice.currency || "USD").toUpperCase();
  if (
    order.currency?.toUpperCase() !== invoiceCurrency ||
    payment.currency?.toUpperCase() !== invoiceCurrency
  ) {
    return { ok: false, reason: "currency_mismatch" };
  }

  const expected = toMinorUnits(invoice.total);
  if (
    !Number.isFinite(expected) ||
    expected <= 0 ||
    order.amount !== expected ||
    payment.amount !== expected
  ) {
    return { ok: false, reason: "amount_mismatch" };
  }

  return { ok: true };
}
