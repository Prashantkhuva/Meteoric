// Cloudflare Turnstile server-side verification (https://developers.cloudflare.com/turnstile/).
// Dependency-free and fetch-injectable so it is unit tested with `node --test`.
//
//   "disabled"    neither NEXT_PUBLIC_TURNSTILE_SITE_KEY nor TURNSTILE_SECRET_KEY is set: the check is off
//                 (local dev, or not rolled out yet)
//   "ok"          Cloudflare confirmed the token
//   "failed"      missing/invalid/expired/reused token, OR only one of the two keys is set (a partial
//                 configuration is refused, never silently skipped): REJECT the submission
//   "unavailable" Cloudflare could not be reached or answered garbage: caller keeps the enquiry but runs it
//                 in degraded mode (stored, no auto-reply/AI), because refusing real customers during a
//                 third-party outage is worse than a small abuse window.
export type TurnstileResult = "disabled" | "ok" | "failed" | "unavailable";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(
  token: string | undefined | null,
  ip: string | null,
  opts: { secret?: string; siteKey?: string; fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<TurnstileResult> {
  const secret = opts.secret ?? process.env.TURNSTILE_SECRET_KEY;
  const siteKey = opts.siteKey ?? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!secret && !siteKey) return "disabled";
  if (!secret || !siteKey) {
    // Partial config: the widget (site key) and the check (secret) must be set together.
    console.error("Turnstile misconfigured: set both NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY");
    return "failed";
  }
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
