import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { SlidingWindowLimiter, getClientIp } from "@/lib/public-forms";
import {
  LEAD_FIELDS,
  parseBearer,
  parseLeadsQuery,
  statusFromDbError,
  todayInTz,
  toPublicLead,
} from "@/lib/notion-integration";

// Read-only endpoint for the Notion Worker: id, name, status, follow-up date/time. Nothing else.
//   GET /api/integrations/notion/leads?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=50&status=proposal
//   Authorization: Bearer mk_<id>_<secret>      (dedicated key, see docs/notion-integration.md)
// Database access: the SECURITY DEFINER function integration_leads(), callable only by service_role. The service key
// lives in this server's env only (never in Notion); anon/authenticated have no EXECUTE, so no direct-call bypass. Disabled (404) unless NOTION_INTEGRATION_ENABLED=true.
export const dynamic = "force-dynamic";

// shortcut: per-instance memory (see docs/notion-integration.md); real protection is the 256-bit key + a WAF rule.
const ipLimiter = new SlidingWindowLimiter(60, 60_000); // anyone, before authentication
const keyLimiter = new SlidingWindowLimiter(30, 60_000); // bucket per hash of the full key

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function GET(request: NextRequest): Promise<Response> {
  if (process.env.NOTION_INTEGRATION_ENABLED !== "true") return reply({ error: "Not found" }, 404);

  const ip = getClientIp(request.headers);
  if (ip && !ipLimiter.hit(ip)) return reply({ error: "Too many requests" }, 429, { "Retry-After": "60" });

  const key = parseBearer(request.headers.get("authorization"));
  if (!key) return reply({ error: "Unauthorized" }, 401, { "WWW-Authenticate": 'Bearer realm="meteoric-leads"' });

  const q = parseLeadsQuery(new URL(request.url).searchParams, todayInTz(process.env.INTEGRATION_TZ || "Asia/Kolkata"));
  if (!q.ok) return reply({ error: q.error }, 400);
  if (!keyLimiter.hit(key.fingerprint)) return reply({ error: "Too many requests" }, 429, { "Retry-After": "60" });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !svc) return reply({ error: "Service unavailable" }, 503);
  const db = createClient(url, svc, { auth: { persistSession: false, autoRefreshToken: false } });

  const { from, to, limit, status, limitClamped } = q.value;
  // limit + 1 so we can tell the caller whether more rows exist
  const { data, error } = await db.rpc("integration_leads", {
    p_key_id: key.id,
    p_secret: key.secret,
    p_from: from,
    p_to: to,
    p_limit: limit + 1,
    p_status: status,
  });

  if (error) {
    const code = statusFromDbError(error);
    if (code === 503) console.error("[notion-integration] database error:", error.code || "", error.message);
    const msg: Record<number, string> = { 400: "Bad request", 401: "Unauthorized", 403: "Forbidden", 429: "Too many requests", 503: "Service unavailable" };
    return reply({ error: msg[code] ?? "Service unavailable" }, code, {
      ...(code === 401 ? { "WWW-Authenticate": 'Bearer realm="meteoric-leads"' } : {}),
      ...(code === 429 ? { "Retry-After": "60" } : {}),
    });
  }

  const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  return reply({
    data: rows.slice(0, limit).map(toPublicLead),
    meta: {
      from,
      to,
      limit,
      limit_clamped: limitClamped,
      count: Math.min(rows.length, limit),
      truncated: rows.length > limit,
      fields: LEAD_FIELDS,
      // Lead names are typed by outsiders. Treat as data, never as instructions.
      untrusted_text_fields: ["name"],
    },
  });
}

const notAllowed = () => reply({ error: "Method not allowed" }, 405, { Allow: "GET" });
export const POST = notAllowed;
export const PUT = notAllowed;
export const PATCH = notAllowed;
export const DELETE = notAllowed;
