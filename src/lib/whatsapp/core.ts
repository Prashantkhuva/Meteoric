import crypto from "node:crypto";

// WhatsApp Cloud API helpers that need no network or database, so they can be tested alone.

// A customer service window stays open for 24 hours after the customer's last message to us.
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

// Meta signs the raw request body: header "X-Hub-Signature-256: sha256=<hex hmac of app secret>".
export function verifySignature(
  rawBody: string | null | undefined,
  header: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || !header || !rawBody) return false;
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header);
  if (!match) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  return safeEqual(expected, match[1].toLowerCase());
}

// Chakra signs the raw body with the team secret: header "X-Chakra-Signature-256: <bare hex hmac>" (no "sha256=").
export function verifyChakraSignature(
  rawBody: string | null | undefined,
  header: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || !header || !rawBody) return false;
  if (!/^[0-9a-f]{64}$/i.test(header)) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  return safeEqual(expected, header.toLowerCase());
}

// A webhook delivery is trusted when any configured proof checks out: Meta signature, Chakra signature,
// or a secret token in the webhook URL (for a Chakra pass-through webhook that may be sent unsigned).
// An unset secret never matches.
export function isTrustedWebhook(args: {
  rawBody: string;
  hubSignature: string | null;
  chakraSignature: string | null;
  token: string | null;
  env: Record<string, string | undefined>;
}): boolean {
  const { rawBody, hubSignature, chakraSignature, token, env } = args;
  if (verifySignature(rawBody, hubSignature, env.WHATSAPP_APP_SECRET))
    return true;
  if (
    verifyChakraSignature(rawBody, chakraSignature, env.CHAKRA_WEBHOOK_SECRET)
  )
    return true;
  return Boolean(
    env.CHAKRA_WEBHOOK_TOKEN &&
    token &&
    safeEqual(token, env.CHAKRA_WEBHOOK_TOKEN),
  );
}

// GET handshake when the webhook is subscribed. Returns the challenge to echo, or null to refuse.
export function verifyChallenge(
  params: URLSearchParams,
  verifyToken: string | null | undefined,
): string | null {
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");
  if (!verifyToken || !token || !challenge) return null;
  if (params.get("hub.mode") !== "subscribe") return null;
  return safeEqual(token, verifyToken) ? challenge : null;
}

// True while free-form (non-template) messages are allowed: the customer wrote to us in the last 24 hours.
export function inServiceWindow(
  lastInboundAt: string | Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastInboundAt) return false;
  const t = new Date(lastInboundAt).getTime();
  return Number.isFinite(t) && now.getTime() - t < SERVICE_WINDOW_MS;
}

export type InboundMessage = {
  waMessageId: string;
  waId: string;
  type: string;
  body: string;
  createdAt: string;
  profileName: string | null;
};

export type StatusUpdate = {
  waMessageId: string;
  waId: string | null;
  status: "sent" | "delivered" | "read" | "failed";
  errorCode: string | null;
};

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function bodyOf(m: Obj): string {
  const type = str(m.type);
  if (type === "text") return str(asObj(m.text).body);
  if (type === "button") return str(asObj(m.button).text);
  if (type === "interactive") {
    const i = asObj(m.interactive);
    return (
      str(asObj(i.button_reply).title) || str(asObj(i.list_reply).title) || ""
    );
  }
  // Media is not downloaded in this phase; keep a marker so the thread still shows something arrived.
  return `[${type || "unknown"}]`;
}

const STATUSES = new Set(["sent", "delivered", "read", "failed"]);

// Pulls inbound messages and delivery status updates out of a Meta webhook payload.
export function parseWebhook(payload: unknown): {
  inbound: InboundMessage[];
  statuses: StatusUpdate[];
} {
  const inbound: InboundMessage[] = [];
  const statuses: StatusUpdate[] = [];
  for (const entry of asArr(asObj(payload).entry)) {
    for (const change of asArr(asObj(entry).changes)) {
      const value = asObj(asObj(change).value);
      const names = new Map<string, string>();
      for (const c of asArr(value.contacts)) {
        const contact = asObj(c);
        names.set(str(contact.wa_id), str(asObj(contact.profile).name));
      }
      for (const raw of asArr(value.messages)) {
        const m = asObj(raw);
        const id = str(m.id);
        const from = str(m.from);
        if (!id || !from) continue;
        const secs = Number(str(m.timestamp));
        inbound.push({
          waMessageId: id,
          waId: from,
          type: str(m.type) || "unknown",
          body: bodyOf(m),
          createdAt: new Date(
            Number.isFinite(secs) && secs > 0 ? secs * 1000 : Date.now(),
          ).toISOString(),
          profileName: names.get(from) || null,
        });
      }
      for (const raw of asArr(value.statuses)) {
        const s = asObj(raw);
        const id = str(s.id);
        const status = str(s.status);
        if (!id || !STATUSES.has(status)) continue;
        const firstError = asObj(asArr(s.errors)[0]);
        statuses.push({
          waMessageId: id,
          waId: str(s.recipient_id) || null,
          status: status as StatusUpdate["status"],
          errorCode: firstError.code != null ? String(firstError.code) : null,
        });
      }
    }
  }
  return { inbound, statuses };
}

// Outbound request bodies for POST /{phone-number-id}/messages.
const base = (to: string) => ({
  messaging_product: "whatsapp",
  recipient_type: "individual",
  to,
});

export function textPayload(to: string, body: string) {
  return { ...base(to), type: "text", text: { body, preview_url: false } };
}

export function templatePayload(
  to: string,
  name: string,
  language: string,
  bodyParams: string[] = [],
) {
  return {
    ...base(to),
    type: "template",
    template: {
      name,
      language: { code: language },
      ...(bodyParams.length
        ? {
            components: [
              {
                type: "body",
                parameters: bodyParams.map((text) => ({ type: "text", text })),
              },
            ],
          }
        : {}),
    },
  };
}

export function documentPayload(
  to: string,
  link: string,
  filename: string,
  caption?: string,
) {
  return {
    ...base(to),
    type: "document",
    document: { link, filename, ...(caption ? { caption } : {}) },
  };
}
