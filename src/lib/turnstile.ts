// Cloudflare Turnstile server-side verification (https://developers.cloudflare.com/turnstile/).
// Dependency-free and fetch-injectable so it is unit tested with `node --test`.
//
//   "disabled"    TURNSTILE_SECRET_KEY is not set: the check is off (local dev, or not rolled out yet)
//   "ok"          Cloudflare confirmed the token
//   "failed"      missing/invalid/expired/reused token: REJECT the submission
//   "unavailable" Cloudflare could not be reached or answered garbage: caller keeps the enquiry but runs it
//                 in degraded mode (stored, no auto-reply/AI), because refusing real customers during a
//                 third-party outage is worse than a small abuse window.
export type TurnstileResult = "disabled" | "ok" | "failed" | "unavailable";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(
  token: string | undefined | null,
  ip: string | null,
  opts: { secret?: string; fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<TurnstileResult> {
  const secret = opts.secret ?? process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return "disabled";
  if (!token || token.length > 4096) return "failed";

  const fetchFn = opts.fetchFn ?? fetch;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetchFn(VERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 4000),
    });
    if (!res.ok) return "unavailable";
    const json = (await res.json()) as { success?: boolean };
    if (typeof json?.success !== "boolean") return "unavailable";
    return json.success ? "ok" : "failed";
  } catch {
    return "unavailable";
  }
}
