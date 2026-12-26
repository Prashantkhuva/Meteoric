// Confirm-tier tool that sends a WhatsApp message. Owner rules: the number must already belong to a lead
// or client (no bypass), free-form text or a PDF document only inside the customer's 24-hour window, and
// the paid template only with explicit consent. Checked at preview and again at send time.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, writeResult } from "../shape.js";

const MAX_TEXT = 1000;
const MAX_CAPTION = 500;
const DOC_TYPES = [
  "invoice",
  "receipt",
  "proposal",
  "agreement",
  "welcome",
  "acceptance",
];

async function check(args, ctx) {
  const rec = await ctx.deps.read.whatsappRecipient(args.to);
  if (!rec) return { error: "Could not check the recipient." };
  if (rec.error === "invalid")
    return { error: "Invalid phone number. Include the country code." };
  if (rec.error === "unknown")
    return { error: "Not a known lead or client number. Nothing was sent." };
  if (rec.error || !rec.waId)
    return { error: "Could not check the recipient." };
  const waId = rec.waId;

  if (args.kind === "document") {
    const doc = args.document;
    if (!doc) return { error: "Document needs document: { type, id }." };
    const caption = (args.text ?? "").trim();
    if (caption.length > MAX_CAPTION)
      return { error: `Caption must be at most ${MAX_CAPTION} characters.` };
    const open = await ctx.deps.read.whatsappWindow(waId);
    if (failed(open)) return { error: "Could not check the 24-hour window." };
    if (open !== true)
      return {
        error:
          "24-hour window is closed. The customer must message first before a document can be sent.",
      };
    return {
      waId,
      input: {
        to: waId,
        kind: "document",
        document: {
          type: doc.type,
          id: doc.id,
          ...(doc.payment ? { payment: doc.payment } : {}),
        },
        ...(caption ? { caption } : {}),
      },
    };
  }
  if (args.kind === "text") {
    const text = (args.text ?? "").trim();
    if (!text || text.length > MAX_TEXT)
      return { error: `Text must be 1 to ${MAX_TEXT} characters.` };
    const open = await ctx.deps.read.whatsappWindow(waId);
    if (failed(open)) return { error: "Could not check the 24-hour window." };
    if (open !== true)
      return {
        error:
          '24-hour window is closed. The customer must message first, or use kind "template" with consent (paid).',
      };
    return { waId, input: { to: waId, kind: "text", text } };
  }
  if (args.consent !== true)
    return {
      error:
        "Template needs consent: true, meaning the customer agreed to WhatsApp messages.",
    };
  return { waId, input: { to: waId, kind: "template", consent: true } };
}

export const whatsappSend = defineTool({
  name: "whatsapp_send",
  tier: "confirm",
  description:
    'Send a WhatsApp message to a known lead or client number. kind "text" works only inside the customer\'s 24-hour window (they messaged in the last 24h). kind "document" sends one admin PDF (invoice, receipt, proposal, agreement, welcome, acceptance) the same way, also only inside the window; pass document: { type, id } and an optional caption in text. kind "template" sends the approved template outside the window, needs consent: true, and is charged by Meta. Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to send.',
  inputSchema: z
    .object({
      to: z.string().min(5).max(40),
      kind: z.enum(["text", "template", "document"]),
      text: z.string().max(4000).optional(),
      document: z
        .object({
          type: z.enum(DOC_TYPES),
          id: z.number().int().min(1),
          payment: z.number().int().min(1).optional(),
        })
        .strict()
        .optional(),
      consent: z.boolean().optional(),
    })
    .strict(),
  async preview(args, ctx) {
    const c = await check(args, ctx);
    if (c.error) return c;
    const isText = c.input.kind === "text";
    const isDoc = c.input.kind === "document";
    return {
      summary: isDoc
        ? `Send the ${c.input.document.type} PDF (id ${c.input.document.id}) to +${c.waId} on WhatsApp: it goes out immediately on confirm.`
        : isText
          ? `Send WhatsApp text to +${c.waId}: it goes out immediately on confirm.`
          : `Send the approved WhatsApp template to +${c.waId}: Meta charges for template messages. It goes out immediately on confirm.`,
      recipient_number: `+${c.waId}`,
      kind: c.input.kind,
      ...(isText && { text: c.input.text }),
      ...(isDoc && {
        document: c.input.document,
        ...(c.input.caption && { caption: c.input.caption }),
      }),
      sends_immediately: true,
    };
  },
  async handler(args, ctx) {
    const c = await check(args, ctx);
    if (c.error) return c;
    const r = await ctx.deps.write.sendWhatsapp(c.input, ctx.userId);
    return r && r.ok === false
      ? { error: r.error || "Could not send the WhatsApp message." }
      : writeResult(r, "Could not send the WhatsApp message.");
  },
});
