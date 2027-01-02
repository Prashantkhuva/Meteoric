// Runs the owner reminders: reads open contracts and unpaid invoices with the caller's client and
// sends one notification per plan. Not a "use server" module; only the cron route calls it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createNotification } from "@/lib/notifications";
import { PAYMENTS_SELECT, withBalance } from "@/lib/invoice-balance";
import {
  planContractReminders,
  planInvoiceReminders,
} from "@/lib/journey-reminders";

export async function runJourneyReminders(
  supabase: SupabaseClient,
  now = Date.now(),
): Promise<{ sent: number; errors: string[] }> {
  const errors: string[] = [];

  const [contracts, invoices] = await Promise.all([
    supabase
      .from("contracts")
      .select(
        "id, status, version, created_at, signed_at, expires_at, client_id, project:projects(name, status), client:clients(name)",
      )
      .in("status", ["sent", "viewed", "signed"]),
    supabase
      .from("invoices")
      .select(
        `id, status, invoice_number, total, currency, due_date, client:clients(name), ${PAYMENTS_SELECT}`,
      )
      .in("status", ["sent", "overdue", "partial"])
      .lt("due_date", new Date(now).toISOString()),
  ]);
  if (contracts.error) errors.push(`contracts: ${contracts.error.message}`);
  if (invoices.error) errors.push(`invoices: ${invoices.error.message}`);

  const plans = [
    ...planContractReminders(
      (contracts.data ?? []) as unknown as Parameters<
        typeof planContractReminders
      >[0],
      now,
    ),
    ...planInvoiceReminders(
      (invoices.data ?? []).map(withBalance) as unknown as Parameters<
        typeof planInvoiceReminders
      >[0],
      now,
    ),
  ];

  let sent = 0;
  for (const p of plans) {
    if (await createNotification(p)) sent++;
  }
  return { sent, errors };
}
