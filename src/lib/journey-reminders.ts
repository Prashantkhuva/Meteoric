// Nudges for the owner (in-app + push), not for the client: a contract nobody has signed, a client
// signature waiting for our countersign, and an invoice that stays unpaid. The client already gets
// overdue-invoice emails from overdue-invoices.ts; nothing here emails or messages a client.
//
// Each reminder has a stable dedupe key (kind, id, threshold), so the daily job can run any number
// of times and a threshold fires once. If the job misses days, only the highest threshold reached
// fires, never a burst.

const DAY_MS = 86_400_000;

// Must match the notifications_type_check migration (20261230000001) and the app's notification list.
export const REMINDER_TYPES = {
  CONTRACT_UNSIGNED: "contract_unsigned",
  CONTRACT_COUNTERSIGN: "contract_countersign",
  INVOICE_OVERDUE: "invoice_overdue",
} as const;

/** Days a contract waits for the client's signature before each nudge. */
export const UNSIGNED_DAYS = [3, 7, 14] as const;
/** Days a client-signed contract waits for our countersign before each nudge. */
export const COUNTERSIGN_DAYS = [1, 3, 7] as const;
/** Days past due before each repeat nudge on an unpaid invoice (day 0 is sent by overdue-invoices). */
export const OVERDUE_DAYS = [7, 14, 30] as const;

export type ReminderPlan = {
  type: string;
  title: string;
  body: string;
  entityType: "client" | "invoice" | null;
  entityId: number | null;
  dedupeKey: string;
};

type ContractRow = {
  id: number;
  status: string;
  version?: number | null;
  created_at: string;
  signed_at?: string | null;
  expires_at?: string | null;
  client_id?: number | null;
  project?: { name?: string | null; status?: string | null } | null;
  client?: { name?: string | null } | null;
};

type InvoiceRow = {
  id: number;
  status: string;
  invoice_number?: string | null;
  total?: number | string | null;
  /** Still owed after part payments. */
  balance?: number;
  currency?: string | null;
  due_date?: string | null;
  client?: { name?: string | null } | null;
};

// A finished or cancelled project never asks for anything.
const CLOSED_PROJECT = new Set(["completed", "cancelled"]);

/** Highest threshold that `days` has reached, or null. */
export function reachedThreshold(
  days: number,
  thresholds: readonly number[],
): number | null {
  let hit: number | null = null;
  for (const t of thresholds) if (days >= t) hit = t;
  return hit;
}

const daysSince = (
  iso: string | null | undefined,
  now: number,
): number | null => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : Math.floor((now - t) / DAY_MS);
};

const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

export function planContractReminders(
  contracts: ContractRow[],
  now = Date.now(),
): ReminderPlan[] {
  const plans: ReminderPlan[] = [];
  for (const c of contracts) {
    if (c.project?.status && CLOSED_PROJECT.has(c.project.status)) continue;

    const waiting = c.status === "sent" || c.status === "viewed";
    const toCountersign = c.status === "signed";
    if (!waiting && !toCountersign) continue;

    const days = daysSince(toCountersign ? c.signed_at : c.created_at, now);
    if (days == null) continue;
    const t = reachedThreshold(
      days,
      toCountersign ? COUNTERSIGN_DAYS : UNSIGNED_DAYS,
    );
    if (t == null) continue;

    const who = c.client?.name || "the client";
    const what = c.project?.name ? ` · ${c.project.name}` : "";
    const expired = waiting && c.expires_at && Date.parse(c.expires_at) < now;

    plans.push({
      type: toCountersign
        ? REMINDER_TYPES.CONTRACT_COUNTERSIGN
        : REMINDER_TYPES.CONTRACT_UNSIGNED,
      title: toCountersign
        ? `Countersign for ${who}`
        : `Contract unsigned · ${who}`,
      body: toCountersign
        ? `Signed ${plural(days)} ago, waiting for your countersignature${what}`
        : `Sent ${plural(days)} ago${expired ? ", the link has expired. Send it again" : ""}${what}`,
      entityType: c.client_id ? "client" : null,
      entityId: c.client_id ?? null,
      dedupeKey: `${toCountersign ? "contract_countersign" : "contract_unsigned"}:${c.id}:${t}`,
    });
  }
  return plans;
}

export function planInvoiceReminders(
  invoices: InvoiceRow[],
  now = Date.now(),
): ReminderPlan[] {
  const plans: ReminderPlan[] = [];
  for (const inv of invoices) {
    if (!["sent", "overdue", "partial"].includes(inv.status)) continue;
    if (inv.status === "partial" && inv.balance === 0) continue;
    const days = daysSince(inv.due_date, now);
    if (days == null) continue;
    const t = reachedThreshold(days, OVERDUE_DAYS);
    if (t == null) continue;

    const label = inv.invoice_number || `#${inv.id}`;
    const amount =
      inv.total != null
        ? `${inv.currency || "USD"} ${Number(inv.balance ?? inv.total).toFixed(2)}`
        : null;
    plans.push({
      type: REMINDER_TYPES.INVOICE_OVERDUE,
      title: `Still unpaid · ${label}`,
      body: [inv.client?.name, amount, `${plural(days)} overdue`]
        .filter(Boolean)
        .join(" · "),
      entityType: "invoice",
      entityId: inv.id,
      dedupeKey: `invoice_overdue:${inv.id}:${t}`,
    });
  }
  return plans;
}
