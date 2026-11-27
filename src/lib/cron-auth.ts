import crypto from "node:crypto";

export type CronAuthResult = { ok: true } | { ok: false; status: 401 | 503; error: string };

/**
 * Fail-closed bearer check for cron endpoints.
 * - CRON_SECRET unset/blank  -> 503 (misconfigured; never allow)
 * - header missing/wrong     -> 401
 * Compared in constant time on SHA-256 digests (equal length, no early exit).
 */
export function checkCronAuth(authHeader: string | null | undefined, secret: string | undefined): CronAuthResult {
  if (!secret || !secret.trim()) {
    return { ok: false, status: 503, error: "Cron not configured" };
  }
  const digest = (v: string) => crypto.createHash("sha256").update(v).digest();
  const given = digest(authHeader || "");
  const expected = digest(`Bearer ${secret}`);
  if (!crypto.timingSafeEqual(given, expected)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}
