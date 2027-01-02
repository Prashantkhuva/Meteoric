export interface InvoicePayment {
  id: number;
  amount: number | string;
  paid_at: string;
  method?: string | null;
  note?: string | null;
}

interface PayableInvoice {
  total?: number | string | null;
  status?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  payments?: Array<Pick<InvoicePayment, "amount" | "paid_at">> | null;
}

/** Embeds an invoice's recorded payments as `payments` in a Supabase select. */
export const PAYMENTS_SELECT =
  "payments:invoice_payments(id, amount, paid_at, method, note)";

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Money in, with its dates, and what is still owed. Invoices marked paid before
 * payments were recorded have no rows, so the missing part counts on the paid date.
 */
export function invoiceMoney(inv: PayableInvoice) {
  const payments = (inv.payments ?? []).map((p) => ({
    amount: Number(p.amount) || 0,
    at: p.paid_at,
  }));
  const sum = payments.reduce((s, p) => s + p.amount, 0);
  let balance = Math.max(0, cents((Number(inv.total) || 0) - sum));
  if (inv.status === "paid" && balance > 0) {
    payments.push({
      amount: balance,
      at: (inv.paid_at || inv.created_at) as string,
    });
    balance = 0;
  }
  return {
    payments,
    received: cents(payments.reduce((s, p) => s + p.amount, 0)),
    balance,
  };
}

/** Adds `received` and `balance` to an invoice row, newest payment first. */
export function withBalance<
  T extends PayableInvoice & { payments?: InvoicePayment[] | null },
>(inv: T) {
  const { received, balance } = invoiceMoney(inv);
  const payments = [...(inv.payments ?? [])].sort(
    (a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at) || b.id - a.id,
  );
  return { ...inv, payments, received, balance };
}
