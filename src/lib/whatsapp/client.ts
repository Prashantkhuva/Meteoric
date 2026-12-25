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
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  // Chakra mode: same Meta payloads through Chakra's thin wrapper, so the Business app number can keep working.
  const chakra = Boolean(env.CHAKRA_API_TOKEN);
  const token = chakra ? env.CHAKRA_API_TOKEN : env.WHATSAPP_TOKEN;
  const pluginId = env.CHAKRA_PLUGIN_ID;
  if (!token || !phoneNumberId || (chakra && !pluginId))
    return { ok: false, error: "WhatsApp is not configured." };
  // The ids go into a URL path: refuse anything that is not a plain id.
  if (
    !/^[\w-]+$/.test(phoneNumberId) ||
    (chakra && !/^[\w-]+$/.test(pluginId!))
  )
    return { ok: false, error: "WhatsApp is not configured." };

  // shortcut: version is env-overridable, not auto-tracked; bump when Meta retires it.
  const version = env.WHATSAPP_GRAPH_VERSION || (chakra ? "v24.0" : "v23.0");
  const url = chakra
    ? `https://api.chakrahq.com/v1/ext/plugin/whatsapp/${pluginId}/api/${version}/${phoneNumberId}/messages`
    : `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      _data?: { whatsappMessageId?: string };
      error?: { message?: string };
      message?: string;
    };
    const id = json.messages?.[0]?.id ?? json._data?.whatsappMessageId;
    if (res.ok && id) return { ok: true, waMessageId: id };
    const detail = String(
      json.error?.message ??
        json.message ??
        `WhatsApp API error (${res.status})`,
    );
    // Never echo the credential back, even if the provider quotes it.
    return { ok: false, error: detail.split(token).join("***").slice(0, 300) };
  } catch {
    return { ok: false, error: "WhatsApp API unreachable." };
  }
}
