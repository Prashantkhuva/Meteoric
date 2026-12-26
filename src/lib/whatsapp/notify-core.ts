import type { DocumentType } from "@/lib/documents/render";
import {
  MAX_CAPTION,
  MAX_TEXT,
  sendWhatsappMessage,
  type PreparedDocument,
  type SendDeps,
} from "@/lib/whatsapp/send";

export type NotifyItem =
  | { kind: "text"; text: string }
  // A document rendered from an admin record (invoice, proposal, ...).
  | {
      kind: "document";
      type: DocumentType;
      id: number;
      payment?: number;
      caption?: string;
    }
  // A file we already hold in memory, such as an email attachment.
  | {
      kind: "file";
      filename: string;
      content: Buffer;
      caption?: string;
    };

export type NotifyOutcome = { sent: number; skipped?: string };

export type NotifyDeps = Omit<SendDeps, "prepareDocument"> & {
  enabled: boolean;
  render(
    type: DocumentType,
    id: number,
    payment?: number,
  ): Promise<PreparedDocument>;
  store(content: Buffer, filename: string): Promise<PreparedDocument>;
};

export function plainText(html: string, max = MAX_TEXT): string {
  const t = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    // Keep what the reader needs from the markup: link targets, list bullets, bold and italic.
    .replace(
      /<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href: string, text: string) => {
        const label = text.replace(/<[^>]+>/g, "").trim();
        return !label || label === href || href.startsWith("mailto:")
          ? label || href
          : `${label} (${href})`;
      },
    )
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<(i|em)>([\s\S]*?)<\/\1>/gi, "_$2_")
    .replace(/<br\s*\/?>|<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

// Sends the WhatsApp copy of an email. Best effort and never throws: the email already went out, so any
// problem (no phone, 24h window closed, WhatsApp off, send error) only skips the WhatsApp copy.
// Items go out in order and stop at the first failure.
export async function notifyWhatsapp(
  phone: string | null | undefined,
  items: NotifyItem[],
  deps: NotifyDeps,
  userId: string | null = null,
): Promise<NotifyOutcome> {
  if (!deps.enabled) return { sent: 0, skipped: "disabled" };
  if (!phone) return { sent: 0, skipped: "no_phone" };
  let sent = 0;
  try {
    for (const item of items) {
      const caption =
        "caption" in item && item.caption
          ? item.caption.slice(0, MAX_CAPTION)
          : undefined;
      const sendDeps: SendDeps = {
        ...deps,
        prepareDocument: async () => {
          if (item.kind === "document")
            return deps.render(item.type, item.id, item.payment);
          if (item.kind === "file")
            return deps.store(item.content, item.filename);
          return { ok: false, error: "No document." };
        },
      };
      const r = await sendWhatsappMessage(
        item.kind === "text"
          ? { to: phone, kind: "text", text: item.text }
          : {
              to: phone,
              kind: "document",
              // The ref is only a label here: prepareDocument above already knows what to render or store.
              document:
                item.kind === "document"
                  ? { type: item.type, id: item.id }
                  : { type: "invoice", id: 1 },
              caption,
            },
        userId,
        sendDeps,
      );
      if (!r.ok) return { sent, skipped: r.code };
      sent++;
    }
  } catch (err) {
    console.warn("[whatsapp:notify] failed:", (err as Error).message);
    return { sent, skipped: "error" };
  }
  return { sent };
}
