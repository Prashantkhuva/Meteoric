"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { createServiceClient } from "@/lib/supabase/service";
import {
  PUBLIC_REVIEW_COLUMNS,
  SlidingWindowLimiter,
  checkEmailLimitApprox,
  floodLevel,
  FLOOD,
  getClientIp,
  parseLeadInput,
  parseReviewInput,
  retryMessage,
  toPublicReview,
  type CountRecent,
} from "@/lib/public-forms";
import { storeLead, storeReview } from "@/lib/submissions";
import { verifyTurnstile } from "@/lib/turnstile";
import { sendNewLeadNotification, sendLeadAutoReply, sendHotLeadAlert } from "@/lib/email/email";
import ReviewNotification from "@/emails/review-notification";
import { sendMail, emailErrorName } from "@/lib/email/resend";
import { getSiteUrl } from "@/config/site-url";
import { callAIJson } from "@/lib/ai/provider";
import { scoreLeadPrompt } from "@/lib/ai/prompts";
import { createNotification, NOTIFICATION_TYPES } from "@/lib/notifications";
import { runDecisionForLead } from "@/lib/decisions";
import type { Lead } from "@/lib/types";
import type { ReviewRow } from "@/data/types";

// Public forms: the anon DB role has no table access. Everything goes through the service-role client, which only
// runs here on the server, after validation, Turnstile and abuse checks. See docs/public-forms-failure-modes.md.
const leadIpLimiter = new SlidingWindowLimiter(5, 10 * 60_000);
const reviewIpLimiter = new SlidingWindowLimiter(3, 60 * 60_000);

const MSG = {
  verify: "Please complete the verification check and try again.",
  ip: "Too many requests from your network. Please wait a few minutes and try again.",
  busy: "We are receiving a very high number of messages right now. Please try again in a few minutes, or book a call instead.",
  leadFailed: "We could not save your enquiry just now. Please email contact@withmeteoric.com or book a call, and we will get back to you.",
  reviewFailed: "We could not save your review just now. Please try again in a few minutes.",
  invalid: "Please check your details and try again.",
};

type FormResult = {
  success: boolean;
  error?: string;
  code?: "verification_failed" | "rate_limited" | "busy" | "invalid" | "failed";
  retryAfterSeconds?: number;
  emailError?: string | null;
  deferred?: boolean;
};

type Svc = NonNullable<ReturnType<typeof createServiceClient>>;

function countRecent(supabase: Svc): CountRecent {
  return async (table, sinceIso, email) => {
    let q = supabase.from(table).select("id", { count: "exact", head: true }).gte("created_at", sinceIso);
    if (email) q = q.eq("email", email);
    const { count, error } = await q;
    if (error) {
      console.warn(`[forms] count failed (${table}):`, error.message);
      return null;
    }
    return count ?? 0;
  };
}

async function recentVolume(supabase: Svc, kind: "lead" | "review") {
  const table = kind === "lead" ? "leads" : "reviews";
  return countRecent(supabase)(table, new Date(Date.now() - FLOOD[kind].ms).toISOString());
}

// Last resort when the database cannot store an enquiry: put the full message in the admin's inbox so it is not
// lost. Returns true only if the email provider accepted it; otherwise the visitor is told it was NOT received.
async function emailLeadToAdmin(data: Lead): Promise<boolean> {
  if (!process.env.RESEND_API_KEY || !process.env.ADMIN_EMAIL) return false;
  try {
    const res = await sendMail({
      from: process.env.FROM_EMAIL || "Meteoric <onboarding@resend.dev>",
      to: [process.env.ADMIN_EMAIL],
      subject: `ENQUIRY NOT SAVED (database error) - ${data.name}`,
      text: ["The database could not store this website enquiry. Add it manually:", "", JSON.stringify(data, null, 2)].join("\n"),
    });
    return !(res as { error?: unknown }).error;
  } catch {
    return false;
  }
}

export async function createLead(input: Lead & { hp?: string; cf?: string }): Promise<FormResult> {
  try {
    const parsed = parseLeadInput(input);
    if (!parsed.ok) return { success: false, code: "invalid", error: parsed.error };
    // Honeypot filled: pretend success, store nothing, send nothing.
    if (parsed.bot) return { success: true, emailError: null };
    // Rebuilt from validated fields only: callers cannot inject source/status/ai_* or extra keys.
    const data: Lead = { ...parsed.data, source: "website" };

    const ip = getClientIp(await headers());
    const captcha = await verifyTurnstile(parsed.token, ip);
    if (captcha === "failed") return { success: false, code: "verification_failed", error: MSG.verify };
    if (ip && !leadIpLimiter.hit(ip)) return { success: false, code: "rate_limited", error: MSG.ip };

    const supabase = createServiceClient();
    if (!supabase) {
      console.error("createLead failed: Supabase not configured (env vars missing)");
      return { success: false, code: "failed", error: MSG.leadFailed };
    }

    // Volume never silently drops a customer: flood = store without side effects; hard ceiling = explicit error.
    const flood = floodLevel("lead", await recentVolume(supabase, "lead"));
    if (flood === "hard") return { success: false, code: "busy", error: MSG.busy };

    const stored = await storeLead(supabase, { ...data }, (email) => checkEmailLimitApprox("lead", email, countRecent(supabase)));
    if (stored.kind === "limited") {
      return { success: false, code: "rate_limited", retryAfterSeconds: stored.retryAfter, error: retryMessage(stored.retryAfter) };
    }
    if (stored.kind === "invalid") return { success: false, code: "invalid", error: MSG.invalid };
    if (stored.kind === "failed") {
      // Not stored. Only report success if the enquiry reached the admin inbox instead.
      if (await emailLeadToAdmin(data)) {
        console.error("[forms] lead delivered by EMAIL FALLBACK only (not in the database)");
        return { success: true, deferred: true, emailError: null };
      }
      return { success: false, code: "failed", error: MSG.leadFailed };
    }

    // Side effects. flood: stored only (no AI, no emails). degraded (atomic function unavailable or Turnstile
    // unreachable): the admin is told, but no auto-reply goes to the unverified address and no AI is called.
    const degraded = stored.degraded || captcha === "unavailable";
    if (flood === "quiet" && !degraded) {
      return { success: true, emailError: null };
    }
    const leadId = stored.id;

    if (!degraded && flood === "normal") {
      after(() => runDecisionForLead({ ...data, id: leadId ?? undefined, status: "inquiry", source: "website" }));
    }

    let aiCategory = null;
    let aiScore = null;
    let aiSummary = null;

    if (!degraded && process.env.GOOGLE_API) {
      try {
        const prompt = scoreLeadPrompt(data);
        const aiRes = await callAIJson(prompt.system, prompt.user);
        if (aiRes && typeof aiRes.score === "number") {
          aiScore = aiRes.score;
          aiCategory = aiRes.category || null;
          aiSummary = aiRes.summary || null;
          await supabase
            .from("leads")
            .update({ ai_score: aiScore, ai_category: aiCategory, ai_summary: aiSummary })
            .eq("id", leadId ?? 0)
            .is("ai_score", null);
        }
      } catch (aiErr) {
        console.warn("[ai] lead scoring failed:", (aiErr as Error)?.message);
      }
    }

    if (aiCategory !== "spam") {
      await createNotification({
        type: NOTIFICATION_TYPES.NEW_LEAD,
        title: data.name || "New lead",
        body: [data.services, data.budget ? `Budget ${data.budget}` : null].filter(Boolean).join(" · ") || null,
        entityType: "lead",
        entityId: leadId ?? null,
      });
    }

    let emailError = null;
    if (!process.env.RESEND_API_KEY) console.log("[resend] enquiry emails skipped: RESEND_API_KEY is not set");
    if (process.env.RESEND_API_KEY) {
      const emails = [];

      if (aiCategory === "spam") {
        // spam: no notification, no auto-reply
      } else if (degraded) {
        emails.push(sendNewLeadNotification(data));
      } else if ((aiScore ?? 0) >= 70) {
        emails.push(sendHotLeadAlert(data, aiScore, aiCategory, aiSummary));
        if (data.email) emails.push(sendLeadAutoReply(data));
      } else {
        emails.push(sendNewLeadNotification(data));
        if (data.email) emails.push(sendLeadAutoReply(data));
      }

      const results = await Promise.allSettled(emails);
      for (const r of results) {
        if (r.status === "rejected") {
          emailError = typeof r.reason === "string" ? r.reason : r.reason?.message || JSON.stringify(r.reason);
        } else if ((r.value as { error?: unknown }).error) {
          const err = (r.value as { error?: unknown }).error;
          emailError = typeof err === "string" ? err : (err as { message?: string })?.message || JSON.stringify(err);
        }
      }
    }

    return { success: true, emailError };
  } catch (err) {
    console.error("createLead error:", err);
    return { success: false, code: "failed", error: MSG.leadFailed };
  }
}

export async function createReview(input: {
  name: string;
  email: string;
  role: string;
  company: string;
  project: string;
  rating: number;
  content: string;
  hp?: string;
  cf?: string;
}): Promise<FormResult> {
  try {
    const parsed = parseReviewInput(input);
    if (!parsed.ok) return { success: false, code: "invalid", error: parsed.error };
    if (parsed.bot) return { success: true };
    const data = parsed.data;

    const ip = getClientIp(await headers());
    const captcha = await verifyTurnstile(parsed.token, ip);
    if (captcha === "failed") return { success: false, code: "verification_failed", error: MSG.verify };
    if (ip && !reviewIpLimiter.hit(ip)) return { success: false, code: "rate_limited", error: MSG.ip };

    const supabase = createServiceClient();
    if (!supabase) return { success: false, code: "failed", error: MSG.reviewFailed };

    const flood = floodLevel("review", await recentVolume(supabase, "review"));
    if (flood === "hard") return { success: false, code: "busy", error: MSG.busy };

    // Always stored pending + unverified: visitors can never publish or self-verify.
    const stored = await storeReview(supabase, { ...data }, (email) => checkEmailLimitApprox("review", email, countRecent(supabase)));
    if (stored.kind === "limited") {
      return { success: false, code: "rate_limited", retryAfterSeconds: stored.retryAfter, error: retryMessage(stored.retryAfter, "review") };
    }
    if (stored.kind === "invalid") return { success: false, code: "invalid", error: MSG.invalid };
    if (stored.kind === "failed") return { success: false, code: "failed", error: MSG.reviewFailed };

    const degraded = stored.degraded || captcha === "unavailable";
    // flood: stored (pending), no emails or AI. degraded: admin email only.
    if (flood === "quiet" && !degraded) return { success: true };

    if (!degraded && process.env.GOOGLE_API && data.content) {
      try {
        const { callAIJson } = await import("@/lib/ai/provider");
        const { reviewModerationPrompt } = await import("@/lib/ai/prompts");
        const prompt = reviewModerationPrompt(data);
        const aiRes = await callAIJson(prompt.system, prompt.user);
        // Publishing visitor text automatically is opt-in (REVIEWS_AUTO_APPROVE=true).
        if (process.env.REVIEWS_AUTO_APPROVE === "true" && aiRes && !aiRes.is_spam && aiRes.score >= 60 && stored.id) {
          await supabase.from("reviews").update({ status: "approved" }).eq("id", stored.id).eq("status", "pending");
        }
      } catch (aiErr) {
        console.warn("[ai] review moderation skipped:", (aiErr as Error)?.message);
      }
    }

    if (!process.env.RESEND_API_KEY) console.log("[resend] review emails skipped: RESEND_API_KEY is not set");
    if (process.env.RESEND_API_KEY) {
      try {
        const siteUrl = getSiteUrl();
        const notice = await sendMail({
          from: process.env.FROM_EMAIL || "Meteoric <onboarding@resend.dev>",
          to: [process.env.ADMIN_EMAIL as string],
          subject: `New review from ${data.name}`,
          react: ReviewNotification({
            name: data.name,
            email: data.email,
            role: data.role,
            company: data.company,
            project: data.project,
            rating: data.rating,
            content: data.content,
            siteUrl,
          }),
        });
        if (notice.error) console.error("[resend] review notification failed:", emailErrorName(notice.error));
      } catch (emailErr) {
        console.error("[resend] review notification failed:", emailErrorName(emailErr));
      }

      if (!degraded) {
        try {
          const { sendReviewThankYou } = await import("@/lib/email/email");
          await sendReviewThankYou(data.email, data.name);
        } catch (tyErr) {
          console.error("[resend] review thank-you failed:", emailErrorName(tyErr));
        }
      }
    }

    return { success: true };
  } catch (err) {
    console.error("createReview error:", err);
    return { success: false, code: "failed", error: MSG.reviewFailed };
  }
}

// TODO(testimonials): Approved reviews are stored in Supabase and cannot be
// verified from repository data. Before every production launch, confirm
// written client permission for each displayed testimonial and verify that
// name, role, and company attribution are accurate.
export async function getApprovedReviews(): Promise<{
  success: boolean;
  error?: string;
  data: ReviewRow[];
}> {
  try {
    const supabase = createServiceClient()
    if (!supabase) {
      return { success: false, error: "Supabase not configured", data: [] }
    }

    // Explicit columns (never "*"): reviewer emails and moderation fields stay server-side.
    const { data, error } = await supabase
      .from("reviews")
      .select(PUBLIC_REVIEW_COLUMNS)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(100)

    if (error) {
      console.error("Supabase select error:", error)
      return { success: false, error: "Could not load reviews", data: [] }
    }

    return { success: true, data: (data || []).map((r) => toPublicReview(r as unknown as Record<string, unknown>)) }
  } catch (err) {
    console.error("getApprovedReviews error:", err)
    return { success: false, error: "Could not load reviews", data: [] }
  }
}
