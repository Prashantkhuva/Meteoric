import {
  Resend,
  type CreateEmailOptions,
  type CreateEmailResponse,
} from "resend";

// Loud startup failure: a silent fallback here once meant mail left from the wrong address.
function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `[email] ${name} is not set — add it to the environment before starting (outbound mail needs a fixed sender)`,
    );
  }
  return value;
}

export const SENDER_NAME = requiredEnv("EMAIL_FROM_NAME");
export const REPLY_TO_ADDRESS = requiredEnv("EMAIL_FROM_SUPPORT");

if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(REPLY_TO_ADDRESS)) {
  throw new Error(
    `[email] EMAIL_FROM_SUPPORT must be a plain email address, got "${REPLY_TO_ADDRESS}"`,
  );
}

// Resend verifies mail.withmeteoric.com for sending; replies must land on
// support@withmeteoric.com (Cloudflare Email Routing), hence both domains allowed.
const DEFAULT_FROM_ADDRESS = "support@mail.withmeteoric.com";
const ALLOWED_FROM = new Set(
  ["contact", "support", "admin", "billing"].flatMap((local) => [
    `${local}@mail.withmeteoric.com`,
    `${local}@withmeteoric.com`,
  ]),
);

// Pure so tests can assert the payload without touching the network.
export function buildSendPayload(
  options: CreateEmailOptions,
): CreateEmailOptions & { reply_to: string } {
  return {
    ...options,
    from: resolveFrom(options.from),
    reply_to: REPLY_TO_ADDRESS,
  };
}

// Caller's explicit from wins when it is one of the four Meteoric senders,
// otherwise the fixed support sender is used. Anything else is a 400.
export function resolveFrom(from?: string | null): string {
  if (!from) return `${SENDER_NAME} <${DEFAULT_FROM_ADDRESS}>`;
  const address = from.match(/<([^<>]+)>/)?.[1]?.trim() ?? from.trim();
  if (!ALLOWED_FROM.has(address.toLowerCase())) {
    const err = new Error(
      `Invalid from address "${address}" — allowed: contact, support, admin or billing @withmeteoric.com / @mail.withmeteoric.com`,
    ) as Error & { status: number };
    err.status = 400;
    throw err;
  }
  return from;
}

// Built only when a key is set. Building it with an undefined key throws when this module loads,
// which made the enquiry form (and every other action importing it) fail when the key was missing.
const client = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;

// Same arguments and result shape as resend.emails.send(). With no key, nothing is sent: the caller
// gets an error result and the server logs one line. The line names no recipient, subject or content.
export async function sendMail(
  options: CreateEmailOptions,
): Promise<CreateEmailResponse> {
  const payload = buildSendPayload(options);
  if (!client) {
    console.log("[resend] email skipped: RESEND_API_KEY is not set");
    return {
      data: null,
      error: { name: "missing_api_key", message: "RESEND_API_KEY is not set" },
    } as unknown as CreateEmailResponse;
  }
  return client.emails.send(payload);
}

// Error name only, for logs: messages and payloads can contain customer details.
export function emailErrorName(err: unknown): string {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === "string" && name ? name : "unknown_error";
}
