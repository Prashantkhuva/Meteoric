// Lead Hunter "Run search" rules for the admin page. Pure functions: no Supabase, no network.
// The database (RLS + column grants) and the worker are the real gate; these checks give readable errors.

import { canUseFunnel } from "./funnel.js";

export const CITY_MIN_LENGTH = 2;
export const CITY_MAX_LENGTH = 80;
export const CATEGORY_MIN_LENGTH = 2;
export const CATEGORY_MAX_LENGTH = 80;

export const MAX_RESULTS_MIN = 1;
export const MAX_RESULTS_MAX = 50;
export const DEFAULT_MAX_RESULTS = 20;

// Must match the worker's SEARCH_MONTHLY_LIMIT (Railway env, default 230). Display only: the worker enforces it.
export const SEARCH_MONTHLY_LIMIT = 230;
export const BUDGET_WARNING_RATIO = 0.8;

// Top category suggestions shown as hints. Free typing is also allowed.
export const CATEGORY_SUGGESTIONS = [
  "Dental clinic",
  "Hospital",
  "Clinic",
  "Restaurant",
  "Cafe",
  "Hotel",
  "Gym",
  "Salon",
  "Pharmacy",
  "Real estate agency",
];

export function canRunSearch(role) {
  return canUseFunnel(role);
}

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function normalizeCity(value) {
  const text = cleanText(value);
  if (text.length < CITY_MIN_LENGTH) return { ok: false, error: "Enter a city (at least 2 letters)." };
  if (text.length > CITY_MAX_LENGTH) {
    return { ok: false, error: `City is longer than ${CITY_MAX_LENGTH} characters.` };
  }
  return { ok: true, value: text };
}

export function normalizeCategory(value) {
  const text = cleanText(value);
  if (text.length < CATEGORY_MIN_LENGTH) {
    return { ok: false, error: "Enter a business type (at least 2 letters)." };
  }
  if (text.length > CATEGORY_MAX_LENGTH) {
    return { ok: false, error: `Business type is longer than ${CATEGORY_MAX_LENGTH} characters.` };
  }
  return { ok: true, value: text };
}

// Empty means the default (20). Anything else must be a whole number from 1 to 50.
export function normalizeMaxResults(value) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return { ok: true, value: DEFAULT_MAX_RESULTS };
  }
  const text = String(value).trim();
  if (!/^\d+$/.test(text))
    return { ok: false, error: "Max results must be a whole number." };
  const n = Number(text);
  if (n < MAX_RESULTS_MIN || n > MAX_RESULTS_MAX) {
    return {
      ok: false,
      error: `Max results must be between ${MAX_RESULTS_MIN} and ${MAX_RESULTS_MAX}.`,
    };
  }
  return { ok: true, value: n };
}

export function normalizeForceRefresh(value) {
  return value === true || value === "true" || value === "on";
}

// The cache key used by the worker is normalised the same way (lower case, single spaces).
export function searchCacheKey({ city, category }) {
  const norm = (s) => cleanText(s).toLowerCase();
  return `${norm(category)}|${norm(city)}`;
}

export function planSearchRequest({
  city,
  category,
  maxResults,
  forceRefresh,
}) {
  const c = normalizeCity(city);
  if (!c.ok) return c;
  const k = normalizeCategory(category);
  if (!k.ok) return k;
  const m = normalizeMaxResults(maxResults);
  if (!m.ok) return m;
  return {
    ok: true,
    row: {
      city: c.value,
      category: k.value,
      // Mirrors the category for now; confirm the worker's expected query format before going live.
      query: k.value,
      max_results: m.value,
      force_refresh: normalizeForceRefresh(forceRefresh),
    },
  };
}

export const CITY_SUGGESTION_LIMIT = 8;

// Suggestions need at least 2 letters. Returns "" when the query is too short to look up.
export function normalizeCityQuery(input) {
  const text = cleanText(input).toLowerCase();
  return text.length < CITY_MIN_LENGTH ? "" : text;
}

// Prefix matches come first, then matches where a later word starts with the query ("york" -> "New York").
// The dataset is sorted by population, so the largest cities win within each group.
export function findCitySuggestions(
  query,
  dataset,
  limit = CITY_SUGGESTION_LIMIT,
) {
  const q = normalizeCityQuery(query);
  if (!q || !Array.isArray(dataset) || !(limit > 0)) return [];

  const prefix = [];
  const wordStart = [];
  for (const city of dataset) {
    const name = String(city.name ?? "").toLowerCase();
    if (name.startsWith(q)) {
      prefix.push(city);
    } else if (
      name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(q))
    ) {
      wordStart.push(city);
    }
  }

  return (
    [...prefix, ...wordStart]
      .map((city) => ({
        label: [city.name, city.region, city.country]
          .filter(Boolean)
          .join(", "),
        name: city.name,
        region: city.region ?? "",
        country: city.country ?? "",
        countryCode: city.countryCode ?? "",
      }))
      // A label longer than the city limit would be refused on submit, so never offer it.
      .filter((suggestion) => suggestion.label.length <= CITY_MAX_LENGTH)
      .slice(0, limit)
  );
}

export const CATEGORY_SUGGESTION_LIMIT = 8;

// Business type suggestions need at least 2 letters, same rule as the city field.
export function normalizeCategoryQuery(input) {
  const text = cleanText(input).toLowerCase();
  return text.length < CATEGORY_MIN_LENGTH ? "" : text;
}

// Prefix matches first, then word-start matches ("dent" -> "Dental clinic", "clinic" -> "Dental clinic").
export function findCategorySuggestions(
  query,
  list,
  limit = CATEGORY_SUGGESTION_LIMIT,
) {
  const q = normalizeCategoryQuery(query);
  if (!q || !Array.isArray(list) || !(limit > 0)) return [];

  const prefix = [];
  const wordStart = [];
  for (const item of list) {
    const text = String(item ?? "").toLowerCase();
    if (text.startsWith(q)) {
      prefix.push(item);
    } else if (
      text.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(q))
    ) {
      wordStart.push(item);
    }
  }
  return [...prefix, ...wordStart].slice(0, limit);
}

// Budget state for the admin bar. Blocked at the limit (the worker refuses anyway), warning from 80%.
export function budgetState(calls, limit = SEARCH_MONTHLY_LIMIT) {
  const used = Number.isFinite(Number(calls))
    ? Math.max(0, Math.floor(Number(calls)))
    : 0;
  const percent = Math.min(100, Math.round((used / limit) * 100));
  let level = "ok";
  if (used >= limit) level = "blocked";
  else if (used >= BUDGET_WARNING_RATIO * limit) level = "warning";
  return { used, limit, percent, level };
}

// Current UTC month, the same key the worker writes ("YYYY-MM").
export function currentMonthKey(now = new Date()) {
  return now.toISOString().slice(0, 7);
}

export function jobStatusLabel(status) {
  const labels = {
    pending: "Pending",
    running: "Running",
    done: "Done",
    failed: "Failed",
    cancelled: "Cancelled",
  };
  return labels[status] ?? status ?? "Unknown";
}
