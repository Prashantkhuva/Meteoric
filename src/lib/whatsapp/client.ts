export type SendResult =
  | { ok: true; waMessageId: string }
  | { ok: false; error: string };

type Env = Record<string, string | undefined>;

// Sends one prepared payload (see core.ts builders) through the WhatsApp Cloud API.
// Never logs or returns the token. WHATSAPP_ENABLED is the kill switch: anything but "true" sends nothing.
export async function sendWhatsapp(
  payload: Record<string, unknown>,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  if (env.WHATSAPP_ENABLED !== "true")
    return { ok: false, error: "WhatsApp sending is disabled." };
  const token = env.WHATSAPP_TOKEN;
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId)
    return { ok: false, error: "WhatsApp is not configured." };

  // shortcut: version is env-overridable, not auto-tracked; bump when Meta retires it.
  const version = env.WHATSAPP_GRAPH_VERSION || "v23.0";
  try {
    const res = await fetchImpl(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };
    const id = json.messages?.[0]?.id;
    if (res.ok && id) return { ok: true, waMessageId: id };
    return {
      ok: false,
      error: (
        json.error?.message ?? `WhatsApp API error (${res.status})`
      ).slice(0, 300),
    };
  } catch {
    return { ok: false, error: "WhatsApp API unreachable." };
  }
}
