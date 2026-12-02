// Lead Hunter "Run search" rules for the admin page. Pure functions: no Supabase, no network.
// The database (RLS + column grants) and the worker are the real gate; these checks give readable errors.

import { canUseFunnel } from "./funnel.js";

export const CITY_MIN_LENGTH = 2;
export const CITY_MAX_LENGTH = 80;
export const CATEGORY_MIN_LENGTH = 2;
export const CATEGORY_MAX_LENGTH = 80;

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

// Staff may only send these columns (migration 08 column grant). max_results and force_refresh are
// NOT granted to staff yet, so the admin page never sends them: the database defaults apply (20, false).
export const STAFF_SEARCH_DEFAULTS = { max_results: 20, force_refresh: false };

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

// The cache key used by the worker is normalised the same way (lower case, single spaces).
export function searchCacheKey({ city, category }) {
  const norm = (s) => cleanText(s).toLowerCase();
  return `${norm(category)}|${norm(city)}`;
}

export function planSearchRequest({ city, category }) {
  const c = normalizeCity(city);
  if (!c.ok) return c;
  const k = normalizeCategory(category);
  if (!k.ok) return k;
  return {
    ok: true,
    row: {
      city: c.value,
      category: k.value,
      // Mirrors the category for now; confirm the worker's expected query format before going live.
      query: k.value,
    },
  };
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
