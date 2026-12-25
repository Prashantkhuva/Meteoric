"use server";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { assertCan, getCallerPermissions } from "@/lib/admin-permissions";
import { sendWhatsapp } from "@/lib/whatsapp/client";
import { inServiceWindow } from "@/lib/whatsapp/core";
import { sendWhatsappMessage } from "@/lib/whatsapp/send";
import { groupConversations } from "@/lib/whatsapp/threads";
import type { MessageRow } from "@/lib/whatsapp/threads";

const COLUMNS = "id, wa_id, direction, body, message_type, status, created_at";
const waIdSchema = z.string().regex(/^\d{8,15}$/);

// whatsapp_messages is not in the generated database types yet, so query through an untyped client.
async function db(): Promise<SupabaseClient> {
  const supabase = await createClient();
  if (!supabase) throw new Error("Supabase not configured");
  return supabase as unknown as SupabaseClient;
}

async function lastInboundAt(supabase: SupabaseClient, waId: string) {
  const { data } = await supabase
    .from("whatsapp_messages")
    .select("created_at")
    .eq("wa_id", waId)
    .eq("direction", "inbound")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.created_at as string | undefined) ?? null;
}

export async function listWhatsappConversations() {
  const denied = await assertCan("view");
  if (denied) return denied;
  try {
    const supabase = await db();
    // shortcut: groups the newest 300 messages in memory, enough for a small inbox; move to SQL if it grows.
    const { data, error } = await supabase
      .from("whatsapp_messages")
      .select(COLUMNS)
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) return { error: "Failed to load conversations" };
    return { data: groupConversations((data ?? []) as MessageRow[]) };
  } catch {
    return { error: "Failed to load conversations" };
  }
}

export async function getWhatsappThread(waId: string) {
  const denied = await assertCan("view");
  if (denied) return denied;
  const parsed = waIdSchema.safeParse(waId);
  if (!parsed.success) return { error: "Invalid number" };
  try {
    const supabase = await db();
    const { data, error } = await supabase
      .from("whatsapp_messages")
      .select(COLUMNS)
      .eq("wa_id", parsed.data)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return { error: "Failed to load messages" };
    const lastInbound = await lastInboundAt(supabase, parsed.data);
    return {
      data: {
        messages: ((data ?? []) as MessageRow[]).reverse(),
        windowOpen: inServiceWindow(lastInbound),
      },
    };
  } catch {
    return { error: "Failed to load messages" };
  }
}

const sendSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("text"),
    to: z.string().max(40),
    text: z.string().max(4000),
  }),
  z.object({
    kind: z.literal("template"),
    to: z.string().max(40),
    consent: z.boolean(),
  }),
]);

export async function sendWhatsappAction(input: unknown) {
  const denied = await assertCan("write");
  if (denied) return denied;
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid input" };
  const caller = await getCallerPermissions();
  if (!caller?.userId) return { error: "Not authenticated", status: 401 };

  try {
    const supabase = await db();
    const outcome = await sendWhatsappMessage(parsed.data, caller.userId, {
      lastInboundAt: (waId) => lastInboundAt(supabase, waId),
      insertOutbound: async (row) => {
        const { error } = await supabase.from("whatsapp_messages").insert(row);
        if (error) throw new Error(error.message);
      },
      send: (payload) => sendWhatsapp(payload),
      now: () => new Date(),
      template: {
        name: process.env.WHATSAPP_TEMPLATE_NAME || "hello_world",
        language: process.env.WHATSAPP_TEMPLATE_LANG || "en_US",
      },
    });
    if (!outcome.ok) return { error: outcome.error, code: outcome.code };
    return { success: true, waId: outcome.waId, logged: outcome.logged };
  } catch {
    return { error: "Failed to send message" };
  }
}
