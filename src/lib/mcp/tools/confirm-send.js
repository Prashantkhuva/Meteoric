// Confirm-tier tools that send email or change money state: proposal_send, invoice_send,
// invoice_record_payment, invoice_mark_paid, email_send. Each preview reads the record and states recipient, amount and the
// side effect; it never calls the action. The handler runs only after the runner consumed the token.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, writeResult } from "../shape.js";
import { untrusted } from "../untrusted.js";

const id = z.number().int().min(1);
const money = (r) => `${r.currency || "INR"} ${Number(r.total ?? 0)}`;
const paidDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();

export const proposalSend = defineTool({
  name: "proposal_send",
  tier: "confirm",
  description:
    "Email a proposal to its lead and mark it sent. Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to send.",
  inputSchema: z.object({ id }),
  async preview(args, ctx) {
    const p = await ctx.deps.read.getProposal(args.id);
    if (failed(p)) return { error: "Proposal not found." };
    const to = p.lead?.email;
    if (!to) return { error: "The lead has no email address." };
    return {
      summary: `Send proposal #${p.id} to its lead: an email will be sent to ${to}. Its status will change from ${p.status} to sent. If the customer messaged on WhatsApp in the last 24 hours, a WhatsApp copy is sent too.`,
      record: {
        type: "proposal",
        id: p.id,
        title: p.title,
        lead_name: untrusted(p.lead.name, "proposals.lead"),
      },
      recipient_email: to,
      current_status: p.status,
      new_status: "sent",
    };
  },
  async handler(args, ctx) {
    const r = await ctx.deps.write.sendProposal(args.id);
    return writeResult(r, "Could not send the proposal.");
  },
});

export const invoiceSend = defineTool({
  name: "invoice_send",
  tier: "confirm",
  description:
    "Email an invoice, with bank details, to its client and mark it sent. Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to send.",
  inputSchema: z.object({ id }),
  async preview(args, ctx) {
    const i = await ctx.deps.read.getInvoice(args.id);
    if (failed(i)) return { error: "Invoice not found." };
    const to = i.client?.email;
    if (!to) return { error: "The client has no email address." };
    const next = ["partial", "paid"].includes(i.status) ? i.status : "sent";
    return {
      summary: `Send invoice ${i.invoice_number} (#${i.id}) for ${money(i)}: an email will be sent to ${to}. The email includes bank details. ${next === i.status ? `Its status stays ${next}.` : `Its status will change from ${i.status} to ${next}.`} If the customer messaged on WhatsApp in the last 24 hours, a WhatsApp copy is sent too.`,
      record: {
        type: "invoice",
        id: i.id,
        invoice_number: i.invoice_number,
        client_name: untrusted(i.client.name, "invoices.client"),
      },
      recipient_email: to,
      amount: { total: Number(i.total ?? 0), currency: i.currency || "INR" },
      current_status: i.status,
      new_status: next,
    };
  },
  async handler(args, ctx) {
    const r = await ctx.deps.write.sendInvoice(args.id);
    return writeResult(r, "Could not send the invoice.");
  },
});

export const invoiceRecordPayment = defineTool({
  name: "invoice_record_payment",
  tier: "confirm",
  description:
    "Record money received against a sent invoice: a part payment (advance, installment) or the last one. Less than the balance makes the invoice partial and sends the client nothing. Clearing the balance marks it paid, completes the linked project and emails the client a payment confirmation. Optional paidAt date (YYYY-MM-DD, default now), method and note. Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to apply.",
  inputSchema: z
    .object({
      id,
      amount: z.number().positive().max(999999999),
      paidAt: paidDate,
      method: z.string().max(40).optional(),
      note: z.string().max(500).optional(),
    })
    .strict(),
  async preview(args, ctx) {
    const i = await ctx.deps.read.getInvoice(args.id);
    if (failed(i)) return { error: "Invoice not found." };
    if (i.status === "draft")
      return { error: "Invoice is a draft. Send it first." };
    if (i.status === "cancelled") return { error: "Invoice is cancelled." };
    const total = Number(i.total ?? 0);
    const balance = i.balance ?? total;
    if (i.status === "paid" || balance <= 0)
      return { error: "Invoice is already fully paid." };
    const currency = i.currency || "INR";
    if (args.amount > balance + 0.005)
      return {
        error: `Amount is more than the balance (${currency} ${balance}).`,
      };
    const left = Math.max(0, Math.round((balance - args.amount) * 100) / 100);
    const to = i.client?.email;
    const effect =
      left > 0
        ? `${currency} ${left} stays owed and the status becomes partial. Nothing is sent to the client.`
        : `This clears the balance: status becomes paid and the linked project is completed.${to ? ` A payment confirmation email is sent to the client at ${to}. If the customer messaged on WhatsApp in the last 24 hours, a WhatsApp copy is sent too.` : ""}`;
    return {
      summary: `Record ${currency} ${args.amount} received for invoice ${i.invoice_number} (#${i.id}), total ${currency} ${total}, balance ${currency} ${balance}. ${effect} Payment date: ${args.paidAt ?? "now"}.`,
      record: {
        type: "invoice",
        id: i.id,
        invoice_number: i.invoice_number,
        client_name: untrusted(i.client?.name, "invoices.client"),
      },
      ...(left <= 0 && to && { recipient_email: to }),
      amount: {
        payment: args.amount,
        total,
        balance_before: balance,
        balance_after: left,
        currency,
      },
      method: args.method ?? null,
      note: args.note ?? null,
      current_status: i.status,
      new_status: left > 0 ? "partial" : "paid",
      paid_at: args.paidAt ?? "now",
    };
  },
  async handler({ id: invoiceId, ...payment }, ctx) {
    const r = await ctx.deps.write.recordInvoicePayment({
      invoiceId,
      ...payment,
    });
    const out = writeResult(r, "Could not record the payment.");
    return out.error
      ? out
      : { ...out, status: r.status ?? "paid", balance: r.balance ?? 0 };
  },
});

export const invoiceMarkPaid = defineTool({
  name: "invoice_mark_paid",
  tier: "confirm",
  description:
    "Mark an invoice paid in full and email the client a payment confirmation. Whatever is still owed is recorded as received. For a part payment use invoice_record_payment. Optional paidAt date (YYYY-MM-DD, default now). Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to apply.",
  inputSchema: z.object({
    id,
    paidAt: paidDate,
  }),
  async preview(args, ctx) {
    const i = await ctx.deps.read.getInvoice(args.id);
    if (failed(i)) return { error: "Invoice not found." };
    if (i.status === "paid") return { error: "Invoice is already paid." };
    const to = i.client?.email;
    if (!to) return { error: "The client has no email address." };
    const total = Number(i.total ?? 0);
    const balance = i.balance ?? total;
    return {
      summary: `Mark invoice ${i.invoice_number} (#${i.id}) for ${money(i)} as paid${balance < total ? ` (${i.currency || "INR"} ${balance} still owed is recorded as received)` : ""}: status becomes paid AND a payment confirmation email is sent to the client at ${to}. Paid date: ${args.paidAt ?? "now"}. If the customer messaged on WhatsApp in the last 24 hours, a WhatsApp copy is sent too.`,
      record: {
        type: "invoice",
        id: i.id,
        invoice_number: i.invoice_number,
        client_name: untrusted(i.client.name, "invoices.client"),
      },
      recipient_email: to,
      amount: { total, balance, currency: i.currency || "INR" },
      current_status: i.status,
      new_status: "paid",
      paid_at: args.paidAt ?? "now",
    };
  },
  async handler(args, ctx) {
    const r = await ctx.deps.write.markInvoiceAsPaid(args.id, args.paidAt);
    // The action's whatsappUrl embeds the invoice share token, so it is not returned.
    return writeResult(r, "Could not mark the invoice as paid.");
  },
});

// Owner rule: every recipient must already be a lead or client email (case-insensitive). No bypass.
async function unknownRecipients(to, ctx) {
  const known = await ctx.deps.read.knownEmails(to);
  if (failed(known) || !Array.isArray(known))
    return { error: "Could not check the recipients." };
  const set = new Set(known.map((a) => String(a).toLowerCase()));
  const bad = to.filter((a) => !set.has(a.toLowerCase()));
  return bad.length
    ? {
        error: `Not a known lead or client email: ${bad.join(", ")}. Nothing was sent.`,
      }
    : {};
}

export const emailSend = defineTool({
  name: "email_send",
  tier: "confirm",
  description:
    "Send a custom email now from a Meteoric address (contact, admin, billing or support), up to 50 recipients, HTML body. No attachments. Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to send.",
  inputSchema: z
    .object({
      from: z.enum(["contact", "admin", "billing", "support"]).optional(),
      subject: z.string().min(1).max(200),
      body: z.string().min(1).max(100000),
      to: z.array(z.email().max(320)).min(1).max(50),
      lead_id: id.optional(),
      client_id: id.optional(),
    })
    .strict(),
  async preview(args, ctx) {
    const unknown = await unknownRecipients(args.to, ctx);
    if (unknown.error) return unknown;
    const from = args.from ?? "contact";
    return {
      summary: `Send email "${args.subject}" from ${from} to ${args.to.length} recipient(s): an email will be sent to ${args.to.join(", ")}. It goes out immediately on confirm. With a single recipient tied to a lead or client, a WhatsApp copy is sent too when their 24-hour window is open.`,
      from,
      subject: args.subject,
      recipients: args.to,
      body: args.body,
      sends_immediately: true,
    };
  },
  async handler(args, ctx) {
    // Re-check at send time: the allowlist may have changed since the preview.
    const unknown = await unknownRecipients(args.to, ctx);
    if (unknown.error) return unknown;
    const { to, from, lead_id, client_id, ...rest } = args;
    const r = await ctx.deps.write.sendCustomEmail({
      from: from ?? "contact",
      ...rest,
      to: JSON.stringify(to),
      ...(lead_id !== undefined && { lead_id }),
      ...(client_id !== undefined && { client_id }),
    });
    return writeResult(r, "Could not send the email.");
  },
});
