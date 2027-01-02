// Overdue-invoice reminders. Not a "use server" module on purpose: every export of a "use server" file is a
// public action, and this function must only run behind a check (the admin action) or the cron secret.
// The caller chooses the Supabase client, so RLS applies to whoever runs it.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSiteUrl } from "@/config/site-url";
import { sendOverdueReminder } from "@/lib/email/email";
import { PAYMENTS_SELECT, withBalance } from "@/lib/invoice-balance";
import { notifyWhatsappAuto } from "@/lib/whatsapp/notify";
import { invoiceOverdueMessage } from "@/lib/whatsapp/messages";
import { createNotification, NOTIFICATION_TYPES } from "@/lib/notifications";

export async function runOverdueCheck(supabase: SupabaseClient) {
  const { data: overdue, error } = await supabase
    .from("invoices")
    .select(
      `*, client:clients(name, email, phone, company), bank_account:bank_accounts(*), ${PAYMENTS_SELECT}`,
    )
    // The admin invoices page flips past-due invoices from sent to overdue as soon as it opens, so match both.
    .in("status", ["sent", "overdue", "partial"])
    .lt("due_date", new Date().toISOString())
    .or(
      `last_reminder_sent_at.is.null,last_reminder_sent_at.lt.${new Date(Date.now() - 86400000 * 3).toISOString()}`,
    );

  if (error) {
    console.error("[overdue] query failed:", error);
    return { sent: 0, errors: [error.message] };
  }

  const errors: string[] = [];
  let sent = 0;

  for (const row of overdue || []) {
    const invoice = withBalance(row);
    if (invoice.received > 0 && invoice.balance <= 0) continue;
    await createNotification({
      type: NOTIFICATION_TYPES.INVOICE_OVERDUE,
      title: `Overdue · ${invoice.invoice_number || `#${invoice.id}`}`,
      body:
        invoice.total != null
          ? `${invoice.currency || "USD"} ${invoice.balance.toFixed(2)}${invoice.client?.name ? ` — ${invoice.client.name}` : ""}`
          : null,
      entityType: "invoice",
      entityId: invoice.id,
      dedupeKey: `invoice_overdue:${invoice.id}`,
    });

    if (!invoice.client?.email) continue;

    const shareToken = invoice.share_token || randomUUID();
    const previewUrl = `${getSiteUrl()}/preview/invoice/${invoice.id}?token=${shareToken}`;

    try {
      await sendOverdueReminder(invoice, invoice.client, previewUrl);
      await notifyWhatsappAuto(invoice.client.phone, [
        {
          kind: "document",
          type: "invoice",
          id: invoice.id,
          caption: invoiceOverdueMessage(invoice.client.name, {
            ...invoice,
            total: invoice.balance,
          }),
        },
      ]);
      await supabase
        .from("invoices")
        .update({
          last_reminder_sent_at: new Date().toISOString(),
          reminder_count: (invoice.reminder_count || 0) + 1,
          share_token: invoice.share_token || shareToken,
        })
        .eq("id", invoice.id);
      sent++;
    } catch (e) {
      errors.push((e as Error).message);
    }
  }

  return { sent, errors };
}
