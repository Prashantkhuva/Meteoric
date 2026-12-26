import type { SupabaseClient } from "@supabase/supabase-js";
import { renderDocument } from "@/lib/documents/render";
import { sendWhatsapp } from "@/lib/whatsapp/client";
import { storeForWhatsapp } from "@/lib/whatsapp/documents";
import {
  notifyWhatsapp,
  type NotifyDeps,
  type NotifyItem,
  type NotifyOutcome,
} from "@/lib/whatsapp/notify-core";
import { createServiceClient } from "@/lib/supabase/service";

export { plainText } from "@/lib/whatsapp/notify-core";
export type { NotifyItem, NotifyOutcome };

// Real dependencies. Uses the service role because automation also runs from cron and payment webhooks,
// where there is no signed-in user; the calling action has already checked the permission.
export function productionNotifyDeps(
  env: Record<string, string | undefined> = process.env,
): NotifyDeps | null {
  const db: SupabaseClient | null = createServiceClient();
  const enabled =
    env.WHATSAPP_ENABLED === "true" && env.WHATSAPP_AUTO_SEND !== "false";
  if (!db || !enabled) return null;
  return {
    enabled,
    lastInboundAt: async (waId) => {
      const { data } = await db
        .from("whatsapp_messages")
        .select("created_at")
        .eq("wa_id", waId)
        .eq("direction", "inbound")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data?.created_at ?? null;
    },
    insertOutbound: async (row) => {
      const { error } = await db.from("whatsapp_messages").insert(row);
      if (error) throw new Error(error.message);
    },
    send: (payload) => sendWhatsapp(payload),
    now: () => new Date(),
    template: {
      name: env.WHATSAPP_TEMPLATE_NAME || "hello_world",
      language: env.WHATSAPP_TEMPLATE_LANG || "en_US",
    },
    render: async (type, id, payment) => {
      const r = await renderDocument(db, type, id, payment ?? null);
      if (!r.ok) return { ok: false, error: r.message };
      return storeForWhatsapp(db, r.buffer, r.filename, "auto");
    },
    store: (content, filename) =>
      storeForWhatsapp(
        db,
        content,
        filename,
        "auto",
        "application/octet-stream",
      ),
  };
}

// One-call helper for the email actions: fire and forget, safe to await.
export async function notifyWhatsappAuto(
  phone: string | null | undefined,
  items: NotifyItem[],
): Promise<NotifyOutcome> {
  try {
    const deps = productionNotifyDeps();
    if (!deps) return { sent: 0, skipped: "disabled" };
    return await notifyWhatsapp(phone, items, deps);
  } catch (err) {
    console.warn("[whatsapp:notify] failed:", (err as Error).message);
    return { sent: 0, skipped: "error" };
  }
}
