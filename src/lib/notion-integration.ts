// Pure helpers for the read-only Notion Worker endpoint (app/api/integrations/notion/leads).
// No imports: unit tested with `node --test` and reused by scripts/integration-keys.mjs.
import crypto from "node:crypto";

/** The ONLY lead fields this integration may ever return. */
export const LEAD_FIELDS = ["id", "name", "status", "follow_up_at", "follow_up_time"] as const;
export type PublicLead = {
  id: number;
  name: string | null;
  status: string | null;
  follow_up_at: string | null; // YYYY-MM-DD
  follow_up_time: string | null; // HH:MM
};

export const LIMITS = { defaultLimit: 50, maxLimit: 200, defaultSpanDays: 7, maxSpanDays: 90 };

// ── credential ───────────────────────────────────────────────────────────────
// Format: mk_<8 hex id>_<43 char base64url secret>. The id is public (lookup); the secret is 256 random bits.
// Only SHA-256(secret) is stored (integration_keys.key_hash), so a database leak does not reveal usable keys.
const KEY_RE = /^mk_([0-9a-f]{8})_([A-Za-z0-9_-]{43})$/;

export const hashSecret = (secret: string) => crypto.createHash("sha256").update(secret, "utf8").digest("hex");

export function generateKey() {
  const id = crypto.randomBytes(4).toString("hex");
  const secret = crypto.randomBytes(32).toString("base64url");
  return { id, secret, key: `mk_${id}_${secret}`, hash: hashSecret(secret) };
}

/** "Authorization: Bearer mk_..." -> { id, secret, fingerprint } or null. Query-string keys are never accepted. */
export function parseBearer(header: string | null | undefined) {
  const m = /^Bearer (\S+)$/.exec((header || "").trim());
  const k = m ? KEY_RE.exec(m[1]) : null;
  if (!k) return null;
  // fingerprint = rate-limit bucket that only someone holding the real secret can consume
  return { id: k[1], secret: k[2], fingerprint: hashSecret(m![1]) };
}

// ── query ────────────────────────────────────────────────────────────────────
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_PARAMS = new Set(["from", "to", "limit", "status"]);

function parseDay(s: string): number | null {
  if (!DATE_RE.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  // reject 2026-02-31 style dates that JS silently rolls over
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s ? null : t;
}
const addDays = (s: string, n: number) => new Date(Date.parse(`${s}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Today's calendar date in the business timezone (follow-up dates are plain dates, not instants). */
export function todayInTz(tz = "Asia/Kolkata", now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type LeadsQuery = { from: string; to: string; limit: number; status: string | null; limitClamped: boolean };

export function parseLeadsQuery(params: URLSearchParams, today: string): { ok: true; value: LeadsQuery } | { ok: false; error: string } {
  for (const k of params.keys()) if (!ALLOWED_PARAMS.has(k)) return { ok: false, error: `Unknown parameter "${k}"` };

  const from = params.get("from") ?? today;
  const f = parseDay(from);
  // validate `from` BEFORE deriving the default `to` from it (addDays throws on garbage)
  const to = params.get("to") ?? (f === null ? "" : addDays(from, LIMITS.defaultSpanDays));
  const t = parseDay(to);
  if (f === null || t === null) return { ok: false, error: "from/to must be real dates in YYYY-MM-DD format" };
  if (f > t) return { ok: false, error: "from must be on or before to" };
  if ((t - f) / 86_400_000 > LIMITS.maxSpanDays) return { ok: false, error: `Date range may not exceed ${LIMITS.maxSpanDays} days` };

  let limit: number = LIMITS.defaultLimit;
  let limitClamped = false;
  const rawLimit = params.get("limit");
  if (rawLimit !== null) {
    if (!/^\d{1,6}$/.test(rawLimit) || Number(rawLimit) < 1) return { ok: false, error: "limit must be a positive integer" };
    limit = Number(rawLimit);
    if (limit > LIMITS.maxLimit) {
      limit = LIMITS.maxLimit;
      limitClamped = true;
    }
  }

  const status = params.get("status");
  if (status !== null && !/^[a-z_]{1,30}$/.test(status)) return { ok: false, error: "status must be lowercase letters/underscores" };

  return { ok: true, value: { from, to, limit, status, limitClamped } };
}

// ── output ───────────────────────────────────────────────────────────────────
// eslint-disable-next-line no-control-regex
const NOISE = new RegExp("[\\u0000-\\u001F\\u007F\\u200B-\\u200F\\u2028\\u2029\\u202A-\\u202E\\uFEFF]", "g");

/** Whitelist + normalise one row. Anything not in LEAD_FIELDS is dropped even if the database returned it. */
export function toPublicLead(row: Record<string, unknown>): PublicLead {
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(NOISE, " ").trim().slice(0, max) || null : null);
  const day = (v: unknown) => (typeof v === "string" && parseDay(v.slice(0, 10)) !== null ? v.slice(0, 10) : null);
  const time = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.slice(0, 5)) ? v.slice(0, 5) : null);
  return {
    id: Number(row.id),
    name: text(row.name, 120),
    status: text(row.status, 30),
    follow_up_at: day(row.follow_up_at),
    follow_up_time: time(row.follow_up_time),
  };
}

/** PostgREST custom error codes raised by integration_leads (PT401/PT403/PT400) -> HTTP status. */
export function statusFromDbError(error: { code?: string } | null | undefined): number {
  switch (error?.code) {
    case "PT401": return 401;
    case "PT403": return 403;
    case "PT400": return 400;
    case "PT429": return 429;
    default: return 503; // function missing, DB down, anything unexpected
  }
}
