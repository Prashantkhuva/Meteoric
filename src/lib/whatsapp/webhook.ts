import { parseWebhook, verifySignature } from "@/lib/whatsapp/core";
import type { InboundMessage, StatusUpdate } from "@/lib/whatsapp/core";

export type WhatsappStore = {
  insertInbound(rows: InboundMessage[]): Promise<void>;
  updateStatus(update: StatusUpdate): Promise<void>;
};

// Verifies and stores one webhook delivery. Returns the HTTP answer for the route.
// A non-200 answer makes Meta retry, so a storage failure answers 500 and a bad signature answers 401.
export async function processWebhook(args: {
  rawBody: string;
  signature: string | null;
  secret: string | undefined;
  // True when the caller already proved the delivery is genuine (see isTrustedWebhook).
  trusted?: boolean;
  store: WhatsappStore;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  if (
    !args.trusted &&
    !verifySignature(args.rawBody, args.signature, args.secret)
  )
    return { status: 401, body: { error: "invalid signature" } };

  let payload: unknown;
  try {
    payload = JSON.parse(args.rawBody);
  } catch {
    return { status: 400, body: { error: "invalid json" } };
  }

  const { inbound, statuses } = parseWebhook(payload);
  try {
    if (inbound.length) await args.store.insertInbound(inbound);
    for (const s of statuses) await args.store.updateStatus(s);
  } catch (err) {
    // Message text is customer data: log the error only, never the payload.
    console.error("[whatsapp:webhook] store failed:", (err as Error).message);
    return { status: 500, body: { error: "store failed" } };
  }
  return { status: 200, body: { received: true } };
}
