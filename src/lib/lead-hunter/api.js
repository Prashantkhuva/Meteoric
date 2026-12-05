// Lead Hunter search API for the admin web and mobile clients. Handlers take the caller's Supabase client
// (Bearer, RLS applies) and return { status, body }. The route files do auth and pass the client in.
// No SerpAPI call here: POST only inserts a pending row; the Railway worker runs the search and enforces the budget.

import {
  budgetState,
  canRunSearch,
  currentMonthKey,
  findCategorySuggestions,
  findCitySuggestions,
  planSearchRequest,
} from "./search.js";

export const LEAD_SEARCH_JOB_LIMIT = 15;
const JOB_COLUMNS =
  "id, city, category, status, result_count, from_cache, error, created_at, finished_at";

// Role gate: superadmin and admin only. ctx is the result of getPermissionsForAuth (null when unknown).
export function roleAllowed(ctx) {
  return canRunSearch(ctx?.role);
}

// Writes are off unless the env flag is exactly "true". Reads stay on.
export function createEnabled(env = process.env) {
  return env.LEAD_SEARCH_API_ENABLED === "true";
}

export async function getUsage(supabase) {
  const { data, error } = await supabase
    .from("lh_search_usage")
    .select("calls")
    .eq("month", currentMonthKey())
    .maybeSingle();
  if (error) return { status: 500, body: { error: "Could not load usage." } };
  return { status: 200, body: budgetState(data?.calls ?? 0) };
}

export async function listJobs(supabase) {
  const { data, error } = await supabase
    .from("search_jobs")
    .select(JOB_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(LEAD_SEARCH_JOB_LIMIT);
  if (error)
    return { status: 500, body: { error: "Could not load searches." } };
  return { status: 200, body: { jobs: data ?? [] } };
}

export async function getJob(supabase, id) {
  const { data, error } = await supabase
    .from("search_jobs")
    .select(JOB_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) return { status: 500, body: { error: "Could not load search." } };
  if (!data) return { status: 404, body: { error: "Search not found." } };
  return { status: 200, body: { job: data } };
}

export async function createJob(supabase, input, env = process.env) {
  if (!createEnabled(env)) {
    return {
      status: 503,
      body: { error: "Lead search creation is disabled." },
    };
  }
  const plan = planSearchRequest(input ?? {});
  if (!plan.ok) return { status: 400, body: { error: plan.error } };

  // Fail closed: if the budget cannot be read, do not queue a search.
  const usage = await getUsage(supabase);
  if (usage.status !== 200) {
    return {
      status: 503,
      body: { error: "Could not check the search budget." },
    };
  }
  if (usage.body.level === "blocked") {
    return {
      status: 429,
      body: { error: "This month's search limit is reached. Try next month." },
    };
  }

  const { data, error } = await supabase
    .from("search_jobs")
    .insert(plan.row)
    .select("id, status")
    .single();
  if (error)
    return { status: 500, body: { error: "Could not queue the search." } };
  return { status: 201, body: { id: data.id, status: data.status } };
}

export function searchCitiesApi(query, cities) {
  return {
    status: 200,
    body: { suggestions: findCitySuggestions(query, cities) },
  };
}

export function searchCategoriesApi(query, categories) {
  return {
    status: 200,
    body: { suggestions: findCategorySuggestions(query, categories) },
  };
}
