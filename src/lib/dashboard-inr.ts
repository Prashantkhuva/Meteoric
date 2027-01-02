import { backfillMissingRates, getExchangeRate } from "@/lib/exchange-rate";
import { istDate } from "@/lib/ist";
import { invoiceMoney, type InvoicePayment } from "@/lib/invoice-balance";
import type { SupabaseClient } from "@supabase/supabase-js";

// INR view for the mobile dashboard, computed beside getStats so its parity test stays untouched.
// INR invoices count at face value; others go through USD at today's rate.
// null values when a non-INR invoice exists and the FX API failed (getExchangeRate returns 1).
export async function getInrRevenue(supabase: SupabaseClient) {
  const { data: rows } = await supabase
    .from("invoices")
    .select(
      "id, status, total, currency, created_at, paid_at, due_date, exchange_rate_to_usd, payments:invoice_payments(amount, paid_at)",
    );
  const invoices = await backfillMissingRates(supabase, rows || []);

  const usdPerInr = await getExchangeRate("INR", "latest");
  const inrPerUsd = usdPerInr !== 1 ? 1 / usdPerInr : null;
  let available = true;

  const now = new Date();
  const DAY = 86_400_000;
  // `week` is unused by the current app; versions up to 0.32.0 patch 1 need it.
  const periodStart = {
    week: now.getTime() - 7 * DAY,
    month: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
    year: new Date(now.getFullYear(), 0, 1).getTime(),
  };
  const prevStart = {
    week: now.getTime() - 14 * DAY,
    month: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(),
    year: new Date(now.getFullYear() - 1, 0, 1).getTime(),
  };
  type Period = keyof typeof periodStart;
  const periods = Object.keys(periodStart) as Period[];
  const periodTotals = Object.fromEntries(
    periods.map((p) => [p, { paid: 0, prev: 0, paidInr: 0, prevInr: 0 }]),
  ) as Record<
    Period,
    { paid: number; prev: number; paidInr: number; prevInr: number }
  >;

  // Every payment, so the app can total any dates the user picks.
  const payments: Array<{ at: string; paid: number; paidInr: number }> = [];

  let totalOutstandingInr = 0;
  let totalOutstandingUsd = 0;
  let overdueTotalUsd = 0;
  let draftTotalInr = 0;
  let draftTotalUsd = 0;
  let totalRevenueInr = 0;
  let overdueTotalInr = 0;
  const monthBuckets: Record<
    string,
    { paidInr: number; outstandingInr: number }
  > = {};

  for (const inv of invoices as Array<{
    total: number | string;
    currency: string | null;
    exchange_rate_to_usd: number | string | null;
    status: string;
    paid_at: string | null;
    created_at: string | null;
    due_date?: string | null;
    payments?: Array<Pick<InvoicePayment, "amount" | "paid_at">> | null;
  }>) {
    const rate = Number(inv.exchange_rate_to_usd) || 1;
    const rupees = (inv.currency || "USD").toUpperCase() === "INR";
    if (!rupees && inrPerUsd === null) available = false;
    const toInr = (n: number) =>
      rupees ? n : inrPerUsd !== null ? n * rate * inrPerUsd : 0;
    const bucket = (d: Date) =>
      (monthBuckets[
        `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`
      ] ??= { paidInr: 0, outstandingInr: 0 });

    if (inv.status === "draft") {
      const total = Number(inv.total) || 0;
      draftTotalInr += toInr(total);
      draftTotalUsd += total * rate;
      continue;
    }
    if (inv.status === "cancelled") continue;

    const { payments: received, balance } = invoiceMoney(inv);
    if (balance > 0) {
      totalOutstandingInr += toInr(balance);
      totalOutstandingUsd += balance * rate;
      bucket(new Date(inv.created_at || now)).outstandingInr += toInr(balance);
      if (
        inv.status === "overdue" ||
        (inv.status === "partial" &&
          inv.due_date &&
          inv.due_date.slice(0, 10) < istDate(now))
      ) {
        overdueTotalInr += toInr(balance);
        overdueTotalUsd += balance * rate;
      }
    }
    for (const p of received) {
      const d = new Date(p.at);
      const paid = p.amount * rate;
      const paidInr = toInr(p.amount);
      totalRevenueInr += paidInr;
      bucket(d).paidInr += paidInr;
      payments.push({ at: d.toISOString(), paid, paidInr });
      const t = d.getTime();
      for (const period of periods) {
        if (t >= periodStart[period]) {
          periodTotals[period].paid += paid;
          periodTotals[period].paidInr += paidInr;
        } else if (t >= prevStart[period]) {
          periodTotals[period].prev += paid;
          periodTotals[period].prevInr += paidInr;
        }
      }
    }
  }

  const monthlyRevenueInr = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
    const b = monthBuckets[key];
    return {
      paidInr: available ? b?.paidInr || 0 : null,
      outstandingInr: available ? b?.outstandingInr || 0 : null,
    };
  });

  return {
    totalOutstandingInr: available ? totalOutstandingInr : null,
    totalRevenueInr: available ? totalRevenueInr : null,
    overdueTotalInr: available ? overdueTotalInr : null,
    // For the web Home when the rupee rate is missing.
    totalOutstandingUsd,
    overdueTotalUsd,
    draftTotalInr: available ? draftTotalInr : null,
    draftTotalUsd,
    monthlyRevenueInr,
    payments: payments.map((p) => ({
      ...p,
      paidInr: available ? p.paidInr : null,
    })),
    revenuePeriods: Object.fromEntries(
      periods.map((p) => [
        p,
        {
          paid: periodTotals[p].paid,
          prev: periodTotals[p].prev,
          paidInr: available ? periodTotals[p].paidInr : null,
          prevInr: available ? periodTotals[p].prevInr : null,
        },
      ]),
    ),
  };
}
