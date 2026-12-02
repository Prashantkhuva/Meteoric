"use server";

// Lead Hunter "Run search" actions. They run with the signed-in user's session and check the role first.
// The insert goes through RLS: column grants (city, category, query, campaign_id) and the policy
// "lh staff insert" (requested_by = auth.uid(), status = 'pending', role superadmin/admin) apply on top.
// The web app never calls SerpAPI; the Railway worker picks up the pending row.

import { createClient } from "@/lib/supabase/server";
import { getCallerPermissions } from "@/lib/admin-permissions";
import { canRunSearch, planSearchRequest } from "@/lib/lead-hunter/search";

async function requireSearchUser() {
  const caller = await getCallerPermissions();
  if (!caller) return { ok: false, error: "Not signed in." };
  if (!canRunSearch(caller.role)) return { ok: false, error: "Not allowed." };
  return { ok: true };
}

export async function requestLeadSearch(input) {
  const role = await requireSearchUser();
  if (!role.ok) return role;

  const plan = planSearchRequest({ city: input?.city, category: input?.category });
  if (!plan.ok) return { ok: false, error: plan.error };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("search_jobs")
    .insert(plan.row)
    .select("id, status")
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, jobId: data.id, status: data.status };
}

export async function getRecentSearchJobs() {
  const role = await requireSearchUser();
  if (!role.ok) return [];

  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("search_jobs")
    .select("id, city, category, status, result_count, from_cache, error, created_at, finished_at")
    .order("created_at", { ascending: false })
    .limit(15);
  return data ?? [];
}
