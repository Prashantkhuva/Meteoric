// WhatsApp copy wording for every email we mirror. One layout everywhere so the chat reads as one voice:
//   Hi *Name*,
//
//   One plain sentence saying what this is.
//
//   *Label*: value
//   *Label*: value
//
//   _Meteoric_
// WhatsApp formatting: *bold*, _italic_. Values we do not control are stripped of those marks first.
// Pure on purpose (no imports) so tests can load it without the app.

const SIGN_OFF = "_Team Meteoric_";

export function clean(value: unknown): string {
  return String(value ?? "")
    .replace(/[*_~`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Contract titles already start with "Agreement:", which the label repeats.
function agreementName(title: unknown): string {
  return clean(title).replace(/^agreement:\s*/i, "");
}

function hi(name?: string | null): string {
  const n = clean(name);
  return n ? `Hi *${n}*,` : "Hi,";
}

type Field = [label: string, value: unknown];

function fields(list: Field[]): string {
  return list
    .filter(([, v]) => clean(v) !== "")
    .map(([k, v]) => `*${k}*: ${clean(v)}`)
    .join("\n");
}

function build(parts: Array<string | null | undefined | false>): string {
  return parts.filter(Boolean).join("\n\n");
}

export function money(currency: unknown, total: unknown): string {
  const n = Number(total);
  return `${clean(currency) || "USD"} ${Number.isFinite(n) ? n.toFixed(2) : clean(total)}`;
}

// due_date arrives as an ISO date or timestamp; show it as "5 Jan 2027".
export function niceDate(value: unknown): string {
  if (!value) return "";
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

type Invoice = {
  invoice_number?: string | null;
  currency?: string | null;
  total?: unknown;
  due_date?: unknown;
};

export function invoiceSentMessage(
  name: string | null | undefined,
  inv: Invoice,
) {
  return build([
    hi(name),
    "Your invoice is attached. We have also emailed it to you.",
    fields([
      ["Invoice", inv.invoice_number],
      ["Amount", money(inv.currency, inv.total)],
      ["Due", niceDate(inv.due_date)],
    ]),
    SIGN_OFF,
  ]);
}

export function invoicePaidMessage(
  name: string | null | undefined,
  inv: Invoice,
) {
  return build([
    hi(name),
    "Payment received. Thank you! Your paid invoice is attached.",
    fields([
      ["Invoice", inv.invoice_number],
      ["Amount", money(inv.currency, inv.total)],
      ["Status", "Paid"],
    ]),
    SIGN_OFF,
  ]);
}

export function invoiceOverdueMessage(
  name: string | null | undefined,
  inv: Invoice,
) {
  return build([
    hi(name),
    "This is a reminder that the invoice below is overdue. A copy is attached. We have also emailed you.",
    fields([
      ["Invoice", inv.invoice_number],
      ["Amount", money(inv.currency, inv.total)],
      ["Was due", niceDate(inv.due_date)],
    ]),
    SIGN_OFF,
  ]);
}

export function proposalSentMessage(
  name: string | null | undefined,
  title: unknown,
) {
  return build([
    hi(name),
    "Your proposal is attached. We have also emailed it to you.",
    fields([["Proposal", title]]),
    SIGN_OFF,
  ]);
}

export function contractInviteMessage(
  name: string | null | undefined,
  title: unknown,
  link: string,
  days: number,
) {
  return build([
    hi(name),
    "Meteoric has sent you an agreement to review and sign. We have also emailed it to you.",
    fields([["Agreement", agreementName(title)]]),
    `*Review and sign*\n${link}`,
    `_The link works for ${days} days._`,
    SIGN_OFF,
  ]);
}

export function contractSignedMessage(
  name: string | null | undefined,
  title: unknown,
) {
  return build([
    hi(name),
    "Thank you for signing. Your signed copy is attached. Meteoric will countersign it next.",
    fields([["Agreement", agreementName(title)]]),
    SIGN_OFF,
  ]);
}

export function contractCompletedMessage(
  name: string | null | undefined,
  title: unknown,
) {
  return build([
    hi(name),
    "The agreement is now signed by both sides. The completed copy is attached. We have also emailed it to you.",
    fields([["Agreement", agreementName(title)]]),
    SIGN_OFF,
  ]);
}

export function welcomeMessage(name: string | null | undefined) {
  return build([
    hi(name),
    "Welcome to Meteoric! We are glad to have you on board.",
    "*What happens next*\n1. Onboarding call to go through your requirements\n2. Project kickoff to set scope, milestones and timelines\n3. Design and development, with updates at every step",
    "We have also emailed you this. Message us here any time.",
    "_Prashant, Founder, Meteoric_",
  ]);
}

// The email's own words, with the subject as a bold heading. No sign-off: the body usually has its own.
export function customEmailMessage(
  subject: string,
  body: string,
  attachmentNames: string[] = [],
) {
  return build([
    `*${clean(subject)}*`,
    body.trim(),
    attachmentNames.length
      ? `_Attached: ${attachmentNames.map(clean).join(", ")}_`
      : "",
  ]);
}
