import { normalizePhone } from "@/lib/phone";
import {
  inServiceWindow,
  templatePayload,
  textPayload,
} from "@/lib/whatsapp/core";
import type { SendResult } from "@/lib/whatsapp/client";

export const MAX_TEXT = 1000;

export type OutboundRow = {
  wa_message_id: string;
  direction: "outbound";
  wa_id: string;
  message_type: string;
  body: string;
  status: "accepted";
  sent_by: string;
};

export type SendDeps = {
  lastInboundAt(waId: string): Promise<string | null>;
  insertOutbound(row: OutboundRow): Promise<void>;
  send(payload: Record<string, unknown>): Promise<SendResult>;
  now(): Date;
  template: { name: string; language: string };
};

export type SendInput =
  | { to: string; kind: "text"; text: string }
  | { to: string; kind: "template"; consent: boolean };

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
        | "send_failed";
    };

// Sends one WhatsApp message on behalf of a signed-in staff user (the caller checks the permission).
// Free-form text is allowed only inside the customer's 24-hour window. Outside it, only the one
// approved template goes out, and only when staff confirm the customer agreed to WhatsApp contact.
export async function sendWhatsappMessage(
  input: SendInput,
  userId: string,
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
  if (input.kind === "text") {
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
