// Shared request handling for the public /sign/{token} routes.
import { createServiceClient } from "@/lib/supabase/service";
import { findByToken } from "./service";

export const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export function visitorOf(request: Request) {
  return {
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: request.headers.get("user-agent"),
  };
}

export async function loadContract(token: string) {
  const service = createServiceClient();
  if (!service) return null;
  const contract = await findByToken(service, token);
  return contract ? { service, contract } : null;
}

export const reply = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: PRIVATE_HEADERS });

// Browsers send Origin on every POST; another site posting here is refused.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

// shortcut: per server instance memory limit, enough with the per-contract limits in the database;
// move to a shared store if abuse shows up.
const hits = new Map<string, number[]>();
export function tooMany(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}
