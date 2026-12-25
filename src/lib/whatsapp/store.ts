import type { SupabaseClient } from "@supabase/supabase-js";
import type { InboundMessage, StatusUpdate } from "@/lib/whatsapp/core";
import type { WhatsappStore } from "@/lib/whatsapp/webhook";

// A late "delivered" must not overwrite "read", so a status only moves forward.
const RANK: Record<string, number> = {
  received: 0,
  accepted: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  failed: 5,
};

export function createSupabaseWhatsappStore(
  supabase: SupabaseClient,
): WhatsappStore {
  return {
    async insertInbound(rows: InboundMessage[]) {
      const { error } = await supabase.from("whatsapp_messages").upsert(
        rows.map((r) => ({
          wa_message_id: r.waMessageId,
          direction: "inbound",
          wa_id: r.waId,
          message_type: r.type,
          body: r.body,
          status: "received",
          created_at: r.createdAt,
        })),
        { onConflict: "wa_message_id", ignoreDuplicates: true },
      );
      if (error) throw new Error(error.message);
    },
    async updateStatus(update: StatusUpdate) {
      const earlier = Object.keys(RANK).filter(
        (s) => RANK[s] < RANK[update.status],
      );
      const { error } = await supabase
        .from("whatsapp_messages")
        .update({ status: update.status, error_code: update.errorCode })
        .eq("wa_message_id", update.waMessageId)
        .eq("direction", "outbound")
        .in("status", earlier);
      if (error) throw new Error(error.message);
    },
  };
}
