import {
  Resend,
  type CreateEmailOptions,
  type CreateEmailResponse,
} from "resend";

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
  if (!client) {
    console.log("[resend] email skipped: RESEND_API_KEY is not set");
    return {
      data: null,
      error: { name: "missing_api_key", message: "RESEND_API_KEY is not set" },
    } as unknown as CreateEmailResponse;
  }
  return client.emails.send(options);
}

// Error name only, for logs: messages and payloads can contain customer details.
export function emailErrorName(err: unknown): string {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === "string" && name ? name : "unknown_error";
}
