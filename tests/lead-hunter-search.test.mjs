import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canRunSearch,
  normalizeCity,
  normalizeCategory,
  planSearchRequest,
  searchCacheKey,
  STAFF_SEARCH_DEFAULTS,
  CATEGORY_SUGGESTIONS,
} from "../src/lib/lead-hunter/search.js";

test("only superadmin and admin may run a search", () => {
  assert.equal(canRunSearch("superadmin"), true);
  assert.equal(canRunSearch("admin"), true);
  assert.equal(canRunSearch("user"), false);
  assert.equal(canRunSearch(null), false);
  assert.equal(canRunSearch(undefined), false);
});

test("city is trimmed and spaces collapsed", () => {
  assert.deepEqual(normalizeCity("  Ahmedabad   city "), { ok: true, value: "Ahmedabad city" });
});

test("city too short or empty is rejected", () => {
  assert.equal(normalizeCity("").ok, false);
  assert.equal(normalizeCity(" a ").ok, false);
});

test("city over 80 characters is rejected", () => {
  assert.equal(normalizeCity("x".repeat(81)).ok, false);
});

test("business type is trimmed and must be 2 to 80 characters", () => {
  assert.deepEqual(normalizeCategory("  Dental   clinic "), { ok: true, value: "Dental clinic" });
  assert.equal(normalizeCategory("k").ok, false);
  assert.equal(normalizeCategory("y".repeat(81)).ok, false);
});

test("plan builds only city, category and query (no max_results or force_refresh)", () => {
  const plan = planSearchRequest({ city: "Rajkot", category: "Dental clinic" });
  assert.equal(plan.ok, true);
  assert.deepEqual(Object.keys(plan.row).sort(), ["category", "city", "query"]);
  assert.equal(plan.row.city, "Rajkot");
  assert.equal(plan.row.category, "Dental clinic");
});

test("plan returns the first validation error", () => {
  const plan = planSearchRequest({ city: "", category: "Dental clinic" });
  assert.equal(plan.ok, false);
  assert.match(plan.error, /city/i);
});

test("cache key is the same for different case and spacing", () => {
  assert.equal(
    searchCacheKey({ city: "  RAJKOT ", category: "Dental  Clinic" }),
    searchCacheKey({ city: "rajkot", category: "dental clinic" }),
  );
});

test("staff defaults match the database defaults", () => {
  assert.deepEqual(STAFF_SEARCH_DEFAULTS, { max_results: 20, force_refresh: false });
});

test("there are 10 category suggestions", () => {
  assert.equal(CATEGORY_SUGGESTIONS.length, 10);
});
