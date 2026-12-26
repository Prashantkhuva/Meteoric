import { normalizePhone } from "@/lib/phone";
import {
  documentPayload,
  inServiceWindow,
  templatePayload,
  textPayload,
} from "@/lib/whatsapp/core";
import type { SendResult } from "@/lib/whatsapp/client";

export const MAX_TEXT = 1000;
export const MAX_CAPTION = 500;

export type OutboundRow = {
  wa_message_id: string;
  direction: "outbound";
  wa_id: string;
  message_type: string;
  body: string;
  status: "accepted";
  sent_by: string | null;
};

export type DocumentRef = {
  type:
    | "invoice"
    | "receipt"
    | "proposal"
    | "agreement"
    | "welcome"
    | "acceptance";
  id: number;
  payment?: number;
};

export type PreparedDocument =
  | { ok: true; link: string; filename: string }
  | { ok: false; error: string };

export type SendDeps = {
  lastInboundAt(waId: string): Promise<string | null>;
  insertOutbound(row: OutboundRow): Promise<void>;
  send(payload: Record<string, unknown>): Promise<SendResult>;
  now(): Date;
  // Renders the PDF and returns a short-lived download link. Only called for kind "document".
  prepareDocument?(doc: DocumentRef): Promise<PreparedDocument>;
  template: { name: string; language: string };
};

export type SendInput =
  | { to: string; kind: "text"; text: string }
  | { to: string; kind: "template"; consent: boolean }
  | { to: string; kind: "document"; document: DocumentRef; caption?: string };

export type SendOutcome =
  | { ok: true; waId: string; waMessageId: string; logged: boolean }
  | {
      ok: false;
      error: string;
      code:
        | "invalid_phone"
        | "invalid_text"
        | "window_closed"
        | "no_consent"
        | "document_failed"
        | "send_failed";
    };

// Sends one WhatsApp message on behalf of a signed-in staff user (the caller checks the permission).
// Free-form text is allowed only inside the customer's 24-hour window. Outside it, only the one
// approved template goes out, and only when staff confirm the customer agreed to WhatsApp contact.
export async function sendWhatsappMessage(
  input: SendInput,
  userId: string | null,
  deps: SendDeps,
): Promise<SendOutcome> {
  const e164 = normalizePhone(input.to).e164;
  if (!e164)
    return {
      ok: false,
      code: "invalid_phone",
      error: "Invalid phone number. Include the country code.",
    };
  const waId = e164.replace(/\D/g, "");

  let payload: Record<string, unknown>;
  let messageType: string;
  let body: string;
  if (input.kind === "document") {
    const caption = input.caption?.trim();
    if (caption && caption.length > MAX_CAPTION)
      return {
        ok: false,
        code: "invalid_text",
        error: `Caption must be at most ${MAX_CAPTION} characters.`,
      };
    const last = await deps.lastInboundAt(waId);
    if (!inServiceWindow(last, deps.now()))
      return {
        ok: false,
        code: "window_closed",
        error:
          "24-hour window is closed. The customer must message first before a document can be sent.",
      };
    const doc = deps.prepareDocument
      ? await deps.prepareDocument(input.document)
      : ({ ok: false, error: "Documents are not available." } as const);
    if (!doc.ok)
      return { ok: false, code: "document_failed", error: doc.error };
    payload = documentPayload(waId, doc.link, doc.filename, caption);
    messageType = "document";
    body = `[document: ${doc.filename}]${caption ? ` ${caption}` : ""}`;
  } else if (input.kind === "text") {
    const text = input.text.trim();
    if (!text || text.length > MAX_TEXT)
      return {
        ok: false,
        code: "invalid_text",
        error: `Message must be 1 to ${MAX_TEXT} characters.`,
      };
    const last = await deps.lastInboundAt(waId);
    if (!inServiceWindow(last, deps.now()))
      return {
        ok: false,
        code: "window_closed",
        error:
          "24-hour window is closed. The customer must message first, or send the template (paid).",
      };
    payload = textPayload(waId, text);
    messageType = "text";
    body = text;
  } else {
    if (input.consent !== true)
      return {
        ok: false,
        code: "no_consent",
        error: "Confirm the customer agreed to WhatsApp messages first.",
      };
    payload = templatePayload(waId, deps.template.name, deps.template.language);
    messageType = "template";
    body = `[template: ${deps.template.name}]`;
  }

  const result = await deps.send(payload);
  if (!result.ok)
    return { ok: false, code: "send_failed", error: result.error };

  // The message is already out. A failed log must not look like a failed send.
  let logged = true;
  try {
    await deps.insertOutbound({
      wa_message_id: result.waMessageId,
      direction: "outbound",
      wa_id: waId,
      message_type: messageType,
      body,
      status: "accepted",
      sent_by: userId,
    });
  } catch (err) {
    logged = false;
    console.error("[whatsapp:send] log failed:", (err as Error).message);
  }
  return { ok: true, waId, waMessageId: result.waMessageId, logged };
}
