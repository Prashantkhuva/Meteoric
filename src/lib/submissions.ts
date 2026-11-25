// Stores a public lead/review, never silently losing one and never reporting a store that did not happen.
// Dependency-free (types only) so it is unit tested with `node --test`.
import type { SupabaseClient } from "@supabase/supabase-js";

export type StoreResult =
  | { kind: "stored"; id: number | null; degraded: boolean } // degraded = the atomic function was unavailable
  | { kind: "limited"; retryAfter: number }
  | { kind: "invalid" }
  | { kind: "failed" }; // nothing could be stored: the caller must NOT report success

type Approx = (email: string | undefined) => Promise<"ok" | "email_limit">;
const log = (m: string) => console.error(`[forms] ${m}`);

/**
 * Normal path: submit_lead() does count + insert atomically under a per-email lock (<= 3 per hour).
 * If that function is unavailable (migration not applied yet, transient DB/API error) the enquiry is NOT dropped:
 * it falls back to an approximate limit check + plain insert and the caller runs it in degraded mode
 * (no auto-reply / AI). If even the insert fails the result is `failed`.
 */
export async function storeLead(
  supabase: SupabaseClient,
  data: Record<string, unknown> & { email?: string | null },
  approx: Approx,
): Promise<StoreResult> {
  const { data: res, error } = await supabase.rpc("submit_lead", { p_lead: data });
  const r = res as { status?: string; id?: number; retry_after_seconds?: number } | null;
  if (!error && r?.status === "ok") return { kind: "stored", id: r.id ?? null, degraded: false };
  if (!error && r?.status === "limited") return { kind: "limited", retryAfter: r.retry_after_seconds ?? 3600 };
  if (!error && r?.status === "invalid") return { kind: "invalid" };

  log(`submit_lead unavailable, using degraded path: ${error?.code || ""} ${error?.message || "unexpected response"}`);
  if ((await approx(data.email ?? undefined)) === "email_limit") return { kind: "limited", retryAfter: 3600 };
  const { data: row, error: insErr } = await supabase
    .from("leads")
    .insert([{ ...data, email: data.email || null, source: "website", status: "inquiry" }])
    .select("id")
    .single();
  if (insErr) {
    log(`degraded lead insert failed: ${insErr.code || ""} ${insErr.message}`);
    return { kind: "failed" };
  }
  return { kind: "stored", id: (row as { id?: number } | null)?.id ?? null, degraded: true };
}

/** Same contract for reviews (1 per email per day). */
export async function storeReview(
  supabase: SupabaseClient,
  data: Record<string, unknown> & { email?: string | null },
  approx: Approx,
): Promise<StoreResult> {
  const { data: res, error } = await supabase.rpc("submit_review", { p_review: data });
  const r = res as { status?: string; id?: number; retry_after_seconds?: number } | null;
  if (!error && r?.status === "ok") return { kind: "stored", id: r.id ?? null, degraded: false };
  if (!error && r?.status === "limited") return { kind: "limited", retryAfter: r.retry_after_seconds ?? 86400 };
  if (!error && r?.status === "invalid") return { kind: "invalid" };

  log(`submit_review unavailable, using degraded path: ${error?.code || ""} ${error?.message || "unexpected response"}`);
  if ((await approx(data.email ?? undefined)) === "email_limit") return { kind: "limited", retryAfter: 86400 };
  const { data: row, error: insErr } = await supabase
    .from("reviews")
    .insert([{ ...data, status: "pending", is_verified: false }])
    .select("id")
    .single();
  if (insErr) {
    log(`degraded review insert failed: ${insErr.code || ""} ${insErr.message}`);
    return { kind: "failed" };
  }
  return { kind: "stored", id: (row as { id?: number } | null)?.id ?? null, degraded: true };
}
