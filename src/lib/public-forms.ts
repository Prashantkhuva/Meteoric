// Input validation + abuse limits for the PUBLIC forms (contact/lead, reviews).
// Pure and dependency-light (zod only) so it is unit-tested with `node --test`.
import { z } from "zod";

// Control chars, zero-width and bidi/line-separator chars: no legitimate use in these fields.
// eslint-disable-next-line no-control-regex
const NOISE = new RegExp("[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\u202A-\u202E\uFEFF]", "g");

// Single-line fields: line breaks/tabs become a space (blocks header and log-line injection).
const clean = (v: unknown) =>
  typeof v === "string" ? v.replace(NOISE, "").replace(/[\r\n\t]+/g, " ").trim() : v;
// Free-text fields keep newlines (LF only).
const cleanMulti = (v: unknown) =>
  typeof v === "string" ? v.replace(NOISE, "").replace(/\r\n?/g, "\n").trim() : v;
const blankToUndef = (v: unknown) => {
  const c = clean(v);
  return c === "" || c === null || c === undefined ? undefined : c;
};

const required = (max: number, min = 1) => z.preprocess(clean, z.string().min(min).max(max));
const optional = (max: number) => z.preprocess(blankToUndef, z.string().max(max).optional());
const optionalMulti = (max: number) =>
  z.preprocess((v) => {
    const c = cleanMulti(v);
    return c === "" || c === null || c === undefined ? undefined : c;
  }, z.string().max(max).optional());
const email = z.preprocess((v) => {
  const c = blankToUndef(v);
  return typeof c === "string" ? c.toLowerCase() : c;
}, z.email().max(254).optional());

// The form sends "<country code> <number>"; a bare country code means "no phone".
const phone = z.preprocess(
  (v) => {
    const c = blankToUndef(v);
    return typeof c === "string" && /^\+?\d{1,4}$/.test(c) ? undefined : c;
  },
  z
    .string()
    .regex(/^[0-9+()\-.\s]{5,40}$/, "Invalid phone number")
    .optional(),
);

// Honeypot: real users never see or fill this; bots do.
const honeypot = optional(200);
// Cloudflare Turnstile response token (verified server-side in src/lib/turnstile.ts).
const captcha = optional(4096);

const leadSchema = z
  .object({
    name: required(120),
    email,
    phone,
    company: optional(120),
    services: optional(500),
    details: optionalMulti(5000),
    budget: optional(100),
    timeline: optional(100),
    hp: honeypot,
    cf: captcha,
  })
  .refine((v) => v.email || v.phone, { message: "Please provide an email or phone number" });

const reviewSchema = z.object({
  name: required(100),
  email: z.preprocess((v) => (typeof clean(v) === "string" ? (clean(v) as string).toLowerCase() : v), z.email().max(254)),
  role: optional(100),
  company: optional(100),
  project: optional(100),
  rating: z.coerce.number().int().min(1).max(5),
  content: z.preprocess(cleanMulti, z.string().min(5).max(2000)),
  hp: honeypot,
  cf: captcha,
});

export type LeadInput = Omit<z.output<typeof leadSchema>, "hp" | "cf">;
export type ReviewInput = Omit<z.output<typeof reviewSchema>, "hp" | "cf">;

export type Parsed<T> =
  | { ok: true; bot: false; data: T; token?: string }
  | { ok: true; bot: true }
  | { ok: false; error: string };

function parseWith<T extends { hp?: string; cf?: string }>(schema: z.ZodType<T>, input: unknown): Parsed<Omit<T, "hp" | "cf">> {
  const r = schema.safeParse(input);
  if (!r.success) {
    const issue = r.error.issues[0];
    const field = issue?.path?.[0];
    return { ok: false, error: field ? `Please check the "${String(field)}" field.` : issue?.message || "Invalid input" };
  }
  const { hp, cf, ...data } = r.data;
  if (hp) return { ok: true, bot: true };
  return { ok: true, bot: false, data, token: cf };
}

export const parseLeadInput = (input: unknown) => parseWith(leadSchema as z.ZodType<z.output<typeof leadSchema>>, input);
export const parseReviewInput = (input: unknown) => parseWith(reviewSchema as z.ZodType<z.output<typeof reviewSchema>>, input);

/** Human retry text for a rate-limited visitor ("about 12 minutes"). */
export function retryMessage(seconds: number | undefined, what: "enquiry" | "review" = "enquiry"): string {
  const s = Math.max(1, Math.ceil(seconds || 0));
  const hours = Math.ceil(s / 3600);
  const wait = s < 90 ? "a minute" : s < 3300 ? `about ${Math.ceil(s / 60)} minutes` : s < 5400 ? "about an hour" : s < 86400 ? `about ${hours} hour${hours === 1 ? "" : "s"}` : "a day";
  return what === "review"
    ? `We already received a review from this email address. Thank you! You can send another in ${wait}.`
    : `We have already received several enquiries from this email address. Please try again in ${wait}, or book a call instead. Your earlier messages are with us.`;
}

/** Only these fields ever leave the server for the public testimonials. No email, id, status. */
export type PublicReview = {
  content: string;
  name: string;
  role: string | null;
  project: string | null;
  rating: number;
  company: string | null;
  is_verified: boolean;
  created_at: string | null;
};

export function toPublicReview(row: Record<string, unknown>): PublicReview {
  const s = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    content: String(row.content ?? ""),
    name: String(row.name ?? ""),
    role: s(row.role),
    project: s(row.project),
    rating: Number(row.rating) || 5,
    company: s(row.company),
    is_verified: row.is_verified === true,
    created_at: s(row.created_at),
  };
}

/** Columns the public query may select. Keep in sync with PublicReview. */
export const PUBLIC_REVIEW_COLUMNS = "content,name,role,project,rating,company,is_verified,created_at";

// ── abuse limits ────────────────────────────────────────────────────────────

/**
 * Per-IP sliding window kept in memory.
 * shortcut: state is per serverless instance, so it only slows a single noisy client;
 * the DB-backed limits below and a WAF rule are the real protection.
 */
export class SlidingWindowLimiter {
  private hits = new Map<string, number[]>();
  private max: number;
  private windowMs: number;
  private now: () => number;
  constructor(max: number, windowMs: number, now: () => number = Date.now) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
  }

  /** true = allowed (and recorded), false = over the limit. */
  hit(key: string): boolean {
    const t = this.now();
    const recent = (this.hits.get(key) || []).filter((x) => t - x < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits) if (v.every((x) => t - x >= this.windowMs)) this.hits.delete(k);
    }
    return true;
  }
}

export function getClientIp(h: { get(name: string): string | null }): string | null {
  const fwd = h.get("x-forwarded-for");
  const ip = (fwd ? fwd.split(",")[0] : h.get("x-real-ip"))?.trim();
  return ip && ip.length <= 64 ? ip : null;
}

export type CountRecent = (table: "leads" | "reviews", sinceIso: string, email?: string) => Promise<number | null>;

// Per-email limits live in the database (submit_lead / submit_review are atomic). These numbers are only used
// by the DEGRADED path (functions missing) as an approximate, non-atomic check.
const PER_EMAIL = {
  lead: { table: "leads" as const, max: 3, ms: 60 * 60_000 },
  review: { table: "reviews" as const, max: 1, ms: 24 * 60 * 60_000 },
};

/** Approximate (check-then-insert) per-email check for degraded mode. A failed count lets the enquiry through. */
export async function checkEmailLimitApprox(
  kind: "lead" | "review",
  emailAddr: string | undefined,
  count: CountRecent,
  now: number = Date.now(),
): Promise<"ok" | "email_limit"> {
  const l = PER_EMAIL[kind];
  if (!emailAddr) return "ok";
  const n = await count(l.table, new Date(now - l.ms).toISOString(), emailAddr);
  return n !== null && n >= l.max ? "email_limit" : "ok";
}

/**
 * Global volume policy. A flood must not be able to block every real customer, so volume never causes a
 * silent drop and the first tier never refuses anyone:
 *   normal: everything runs
 *   quiet : the enquiry is STORED but costly/abusable side effects (auto-reply email, AI call, admin email)
 *           are skipped. Also used when the volume count itself fails (unknown = be careful).
 *   hard  : DB protection ceiling. The visitor gets an explicit "busy, try again / book a call" error; nothing
 *           is reported as sent.
 */
export const FLOOD = {
  lead: { quietAt: 40, hardAt: 300, ms: 10 * 60_000 },
  review: { quietAt: 20, hardAt: 200, ms: 60 * 60_000 },
};
export function floodLevel(kind: "lead" | "review", recent: number | null): "normal" | "quiet" | "hard" {
  if (recent === null) return "quiet";
  const f = FLOOD[kind];
  return recent >= f.hardAt ? "hard" : recent >= f.quietAt ? "quiet" : "normal";
}
