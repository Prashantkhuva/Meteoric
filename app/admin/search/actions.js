"use server";

// Lead Hunter "Run search" actions. They run with the signed-in user's session and check the role first.
// The insert goes through RLS: column grants (city, category, query, campaign_id, max_results, force_refresh)
// and the policy "lh staff insert" (requested_by = auth.uid(), status = 'pending', role superadmin/admin).
// The web app never calls SerpAPI; the Railway worker picks up the pending row and enforces the budget.

import { createClient } from "@/lib/supabase/server";
import { getCallerPermissions } from "@/lib/admin-permissions";
import {
  budgetState,
  canRunSearch,
  currentMonthKey,
  findCategorySuggestions,
  findCitySuggestions,
  planSearchRequest,
} from "@/lib/lead-hunter/search";
// Static import: bundled with the action, not read from disk per request.
import worldCities from "@/lib/lead-hunter/data/world-cities.json";
import businessTypes from "@/lib/lead-hunter/data/business-types.json";

async function requireSearchUser() {
  const caller = await getCallerPermissions();
  if (!caller) return { ok: false, error: "Not signed in." };
  if (!canRunSearch(caller.role)) return { ok: false, error: "Not allowed." };
  return { ok: true };
}

// City autocomplete for the search form. Offline dataset only: no external geocoding call.
export async function searchCities(query) {
  const role = await requireSearchUser();
  if (!role.ok) return role;
  return { ok: true, suggestions: findCitySuggestions(query, worldCities) };
}

// Business type suggestions for the search form. Free text is still accepted.
export async function searchCategories(query) {
  const role = await requireSearchUser();
  if (!role.ok) return role;
  return {
    ok: true,
    suggestions: findCategorySuggestions(query, businessTypes),
  };
}

// This month's SerpAPI usage, read through the staff read policy (migration 10).
export async function getMonthlyUsage() {
  const role = await requireSearchUser();
  if (!role.ok) return budgetState(0);

  const supabase = await createClient();
  if (!supabase) return budgetState(0);
  const { data } = await supabase
    .from("lh_search_usage")
    .select("calls")
    .eq("month", currentMonthKey())
    .maybeSingle();
  return budgetState(data?.calls ?? 0);
}

export async function requestLeadSearch(input) {
  const role = await requireSearchUser();
  if (!role.ok) return role;

  const plan = planSearchRequest({
    city: input?.city,
    category: input?.category,
    maxResults: input?.maxResults,
    forceRefresh: input?.forceRefresh,
  });
  if (!plan.ok) return { ok: false, error: plan.error };

  // Early, readable check. The worker re-checks the budget before any SerpAPI call.
  const usage = await getMonthlyUsage();
  if (usage.level === "blocked") {
    return {
      ok: false,
      error: "This month's search limit is reached. Try next month.",
    };
  }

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
    .select(
      "id, city, category, status, result_count, from_cache, error, created_at, finished_at",
    )
    .order("created_at", { ascending: false })
    .limit(15);
  return data ?? [];
}
