// Output shaping shared by the read tools: bank masking and untrusted wrapping.
import { untrusted } from "./untrusted.js";
import { stripShareTokens } from "./scrub.js";

const BANK_FIELDS = [
  "account_number",
  "iban",
  "routing_number",
  "ifsc",
  "swift_bic",
  "upi_id",
];

// Keep only the last 4 characters. Values of 4 or fewer are hidden entirely, since showing them would be the whole value.
export function maskLast4(value) {
  if (value == null || value === "") return value;
  const s = String(value);
  return s.length > 4 ? `****${s.slice(-4)}` : "****";
}

export function maskBankAccount(account) {
  if (!account || typeof account !== "object") return account ?? null;
  const out = { ...account };
  for (const f of BANK_FIELDS) if (f in out) out[f] = maskLast4(out[f]);
  return out;
}

// Keep the listed plain keys; everything else goes into one untrusted block under `field`.
export function splitUntrusted(row, plainKeys, field, source) {
  if (!row || typeof row !== "object") return row ?? null;
  const plain = {};
  const rest = {};
  for (const [k, v] of Object.entries(row)) {
    if (plainKeys.includes(k)) plain[k] = v;
    else rest[k] = v;
  }
  return { ...plain, [field]: untrusted(rest, source) };
}

// Replace one joined object (e.g. proposal.lead, invoice.client) with its untrusted form.
export function wrapJoined(row, key, source) {
  if (!row || typeof row !== "object" || !(key in row)) return row;
  return { ...row, [key]: untrusted(row[key], source) };
}

export const LEAD_PLAIN = [
  "id",
  "status",
  "ai_score",
  "created_at",
  "updated_at",
  "follow_up_status",
  "follow_up_at",
  "follow_up_time",
];
export const leadView = (row) =>
  splitUntrusted(row, LEAD_PLAIN, "submitted", "leads");

export const clientView = (row) =>
  splitUntrusted(row, ["id", "status", "created_at"], "submitted", "clients");

export const invoiceView = (row) => {
  let out = wrapJoined(stripShareTokens(row), "client", "invoices.client");
  if (out && out.notes != null)
    out = { ...out, notes: untrusted(out.notes, "invoices.notes") };
  if (out?.payments)
    out = {
      ...out,
      payments: out.payments.map((p) =>
        p.note == null
          ? p
          : { ...p, note: untrusted(p.note, "invoice_payments.note") },
      ),
    };
  return out && "bank_account" in out
    ? { ...out, bank_account: maskBankAccount(out.bank_account) }
    : out;
};

export const proposalView = (row) =>
  wrapJoined(stripShareTokens(row), "lead", "proposals.lead");

export const failed = (r) => !r || (typeof r === "object" && "error" in r);

// Change-tier results. Admin actions return { success, id? } or { error }; the error text can hold DB
// internals, so callers pass a fixed message instead.
export const writeResult = (r, errorMessage) =>
  failed(r)
    ? { error: errorMessage }
    : { ok: true, ...(r.id != null && { id: r.id }) };

// Full-replace updates: take `keys` from the current record, let supplied values win, drop nulls.
// "" is kept (it clears a field); undefined means "not supplied".
export function mergeOver(current, supplied, keys) {
  const out = {};
  for (const k of keys) {
    const v = supplied[k] !== undefined ? supplied[k] : current[k];
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

// Confirm-tier previews. Outsider-written names are wrapped; ids, numbers, amounts and addresses stay plain
// because the owner rule is that a preview states them exactly.
export const IRREVERSIBLE =
  "This cannot be undone: the record is permanently removed and will not come back.";

export const deleteSummary = (what) => `Delete ${what}. ${IRREVERSIBLE}`;
