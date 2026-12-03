import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  canRunSearch,
  normalizeCity,
  normalizeCategory,
  normalizeMaxResults,
  normalizeForceRefresh,
  planSearchRequest,
  searchCacheKey,
  budgetState,
  currentMonthKey,
  CATEGORY_SUGGESTIONS,
  SEARCH_MONTHLY_LIMIT,
  DEFAULT_MAX_RESULTS,
  CITY_SUGGESTION_LIMIT,
  normalizeCityQuery,
  findCitySuggestions,
  findCategorySuggestions,
  CATEGORY_SUGGESTION_LIMIT,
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

test("max results: empty means the default 20", () => {
  assert.deepEqual(normalizeMaxResults(""), {
    ok: true,
    value: DEFAULT_MAX_RESULTS,
  });
  assert.deepEqual(normalizeMaxResults(undefined), { ok: true, value: 20 });
});

test("max results: 1 to 50 accepted, outside rejected", () => {
  assert.deepEqual(normalizeMaxResults("1"), { ok: true, value: 1 });
  assert.deepEqual(normalizeMaxResults("50"), { ok: true, value: 50 });
  assert.equal(normalizeMaxResults("0").ok, false);
  assert.equal(normalizeMaxResults("51").ok, false);
});

test("max results: decimals, negatives and text are rejected", () => {
  assert.equal(normalizeMaxResults("2.5").ok, false);
  assert.equal(normalizeMaxResults("-3").ok, false);
  assert.equal(normalizeMaxResults("ten").ok, false);
});

test("force refresh is true only for explicit true values", () => {
  assert.equal(normalizeForceRefresh(true), true);
  assert.equal(normalizeForceRefresh("on"), true);
  assert.equal(normalizeForceRefresh(false), false);
  assert.equal(normalizeForceRefresh(undefined), false);
  assert.equal(normalizeForceRefresh("yes"), false);
});

test("plan builds city, category, query, max_results and force_refresh", () => {
  const plan = planSearchRequest({
    city: "Rajkot",
    category: "Dental clinic",
    maxResults: "10",
    forceRefresh: true,
  });
  assert.equal(plan.ok, true);
  assert.deepEqual(Object.keys(plan.row).sort(), [
    "category",
    "city",
    "force_refresh",
    "max_results",
    "query",
  ]);
  assert.equal(plan.row.max_results, 10);
  assert.equal(plan.row.force_refresh, true);
});

test("plan uses defaults when max results and force refresh are left out", () => {
  const plan = planSearchRequest({ city: "Rajkot", category: "Dental clinic" });
  assert.equal(plan.row.max_results, 20);
  assert.equal(plan.row.force_refresh, false);
});

test("plan returns the first validation error", () => {
  const plan = planSearchRequest({ city: "", category: "Dental clinic" });
  assert.equal(plan.ok, false);
  assert.match(plan.error, /city/i);
  const badMax = planSearchRequest({
    city: "Rajkot",
    category: "Dental clinic",
    maxResults: "99",
  });
  assert.equal(badMax.ok, false);
});

test("cache key is the same for different case and spacing", () => {
  assert.equal(
    searchCacheKey({ city: "  RAJKOT ", category: "Dental  Clinic" }),
    searchCacheKey({ city: "rajkot", category: "dental clinic" }),
  );
});

test("budget: ok below 80%, warning from 80%, blocked at the limit", () => {
  assert.equal(budgetState(0).level, "ok");
  assert.equal(budgetState(183).level, "ok");
  assert.equal(budgetState(184).level, "warning");
  assert.equal(budgetState(229).level, "warning");
  assert.equal(budgetState(230).level, "blocked");
  assert.equal(budgetState(400).level, "blocked");
});

test("budget: percent is capped at 100 and used is never negative", () => {
  assert.equal(budgetState(400).percent, 100);
  assert.equal(budgetState(-5).used, 0);
  assert.equal(budgetState(null).used, 0);
  assert.equal(budgetState(115).percent, 50);
});

test("budget: limit matches the worker default (230)", () => {
  assert.equal(SEARCH_MONTHLY_LIMIT, 230);
  assert.equal(budgetState(0).limit, 230);
});

test("month key is UTC YYYY-MM, the same key the worker writes", () => {
  assert.equal(currentMonthKey(new Date("2026-12-01T23:30:00Z")), "2026-12");
  assert.equal(
    currentMonthKey(new Date("2027-01-01T00:30:00+05:30")),
    "2026-12",
  );
});

test("there are 10 category suggestions", () => {
  assert.equal(CATEGORY_SUGGESTIONS.length, 10);
});

// City autocomplete: offline dataset, no network.
const cityData = JSON.parse(
  readFileSync(
    new URL("../src/lib/lead-hunter/data/world-cities.json", import.meta.url),
    "utf8",
  ),
);
const tinyCities = [
  {
    name: "New York",
    region: "New York",
    country: "United States",
    countryCode: "US",
  },
  { name: "Rajkot", region: "Gujarat", country: "India", countryCode: "IN" },
  { name: "Rajshahi", region: "", country: "Bangladesh", countryCode: "BD" },
  { name: "Monaco", region: "", country: "Monaco", countryCode: "MC" },
];

test("city query: under 2 characters is empty, trimmed and lower cased otherwise", () => {
  assert.equal(normalizeCityQuery(""), "");
  assert.equal(normalizeCityQuery(" a "), "");
  assert.equal(normalizeCityQuery("  New   Y "), "new y");
});

test("city suggestions: 0 or 1 character returns []", () => {
  assert.deepEqual(findCitySuggestions("", tinyCities), []);
  assert.deepEqual(findCitySuggestions("r", tinyCities), []);
  assert.deepEqual(findCitySuggestions(" r ", tinyCities), []);
});

test("city suggestions: 2-letter prefix returns matches", () => {
  const names = findCitySuggestions("ra", tinyCities).map((c) => c.name);
  assert.deepEqual(names, ["Rajkot", "Rajshahi"]);
});

test("city suggestions: matching ignores case", () => {
  assert.deepEqual(
    findCitySuggestions("RA", tinyCities),
    findCitySuggestions("ra", tinyCities),
  );
  assert.deepEqual(findCitySuggestions("rAj", tinyCities).length, 2);
});

test("city suggestions: a later word can start the match (york finds New York)", () => {
  const names = findCitySuggestions("york", tinyCities).map((c) => c.name);
  assert.deepEqual(names, ["New York"]);
  assert.ok(
    findCitySuggestions("york", cityData).some(
      (c) => c.label === "New York City, New York, United States",
    ),
  );
});

test("city suggestions: prefix matches come before word-start matches", () => {
  const data = [
    { name: "Old Rajkot", region: "", country: "X", countryCode: "XX" },
    { name: "Rajkot", region: "", country: "X", countryCode: "XX" },
  ];
  // Dataset order is Old Rajkot first, but the prefix match still comes first.
  assert.deepEqual(
    findCitySuggestions("ra", data).map((c) => c.name),
    ["Rajkot", "Old Rajkot"],
  );
});

test("city suggestions: default cap is 8, custom limit is respected", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    name: `Aa${i}`,
    region: "",
    country: "Testland",
    countryCode: "TL",
  }));
  assert.equal(findCitySuggestions("aa", many).length, CITY_SUGGESTION_LIMIT);
  assert.equal(CITY_SUGGESTION_LIMIT, 8);
  assert.equal(findCitySuggestions("aa", many, 3).length, 3);
  assert.equal(findCitySuggestions("aa", many, 50).length, 12);
});

test("city suggestions: label is Name, Region, Country and skips an empty region", () => {
  const [withRegion] = findCitySuggestions("ra", tinyCities);
  assert.equal(withRegion.label, "Rajkot, Gujarat, India");
  assert.deepEqual(withRegion, {
    label: "Rajkot, Gujarat, India",
    name: "Rajkot",
    region: "Gujarat",
    country: "India",
    countryCode: "IN",
  });
  const [noRegion] = findCitySuggestions("rajs", tinyCities);
  assert.equal(noRegion.label, "Rajshahi, Bangladesh");
  assert.equal(noRegion.region, "");
});

test("city suggestions: free text that matches nothing returns []", () => {
  assert.deepEqual(findCitySuggestions("zzqx", tinyCities), []);
  assert.deepEqual(findCitySuggestions("zzqx", cityData), []);
});

test("city suggestions: no label is longer than the 80 character city limit", () => {
  const long = [
    {
      name: "A".repeat(60),
      region: "B".repeat(20),
      country: "C",
      countryCode: "XX",
    },
  ];
  assert.deepEqual(findCitySuggestions("aa", long), []);
  for (const suggestion of findCitySuggestions("an", cityData, 50)) {
    assert.ok(suggestion.label.length <= 80);
  }
});

test("city data: bundled dataset has rows with the expected fields", () => {
  assert.ok(cityData.length > 10000);
  for (const row of cityData.slice(0, 50)) {
    assert.deepEqual(Object.keys(row).sort(), [
      "country",
      "countryCode",
      "name",
      "region",
    ]);
  }
});

// Business type autocomplete: same rules as the city field.
const businessTypes = JSON.parse(
  readFileSync(
    new URL("../src/lib/lead-hunter/data/business-types.json", import.meta.url),
    "utf8",
  ),
);
const tinyTypes = [
  "Dental clinic",
  "Hospital",
  "Clinic",
  "Dentist",
  "Real estate agency",
];

test("business type suggestions: 1 letter returns []", () => {
  assert.deepEqual(findCategorySuggestions("", businessTypes), []);
  assert.deepEqual(findCategorySuggestions("d", businessTypes), []);
  assert.deepEqual(findCategorySuggestions(" d ", tinyTypes), []);
});

test("business type suggestions: prefix match comes before word-start match", () => {
  assert.deepEqual(findCategorySuggestions("den", tinyTypes), [
    "Dental clinic",
    "Dentist",
  ]);
  assert.deepEqual(findCategorySuggestions("cli", tinyTypes), [
    "Clinic",
    "Dental clinic",
  ]);
});

test("business type suggestions: word-start match and case-insensitive", () => {
  assert.deepEqual(findCategorySuggestions("CLINIC", tinyTypes), [
    "Clinic",
    "Dental clinic",
  ]);
  assert.deepEqual(findCategorySuggestions("real", tinyTypes), [
    "Real estate agency",
  ]);
  assert.deepEqual(findCategorySuggestions("estate", tinyTypes), [
    "Real estate agency",
  ]);
});

test("business type suggestions: limit defaults to 8", () => {
  const many = Array.from({ length: 12 }, (_, i) => `Cafe ${i}`);
  assert.equal(
    findCategorySuggestions("ca", many).length,
    CATEGORY_SUGGESTION_LIMIT,
  );
  assert.equal(CATEGORY_SUGGESTION_LIMIT, 8);
  assert.equal(findCategorySuggestions("ca", many, 3).length, 3);
});

test("business type suggestions: bundled list is 200-300 unique entries", () => {
  assert.ok(businessTypes.length >= 200 && businessTypes.length <= 300);
  assert.equal(
    new Set(businessTypes.map((t) => t.toLowerCase())).size,
    businessTypes.length,
  );
});

test("business type: unknown free text still passes planSearchRequest", () => {
  const plan = planSearchRequest({
    city: "Rajkot",
    category: "Mobile repair kiosk",
    maxResults: "",
    forceRefresh: false,
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.row.category, "Mobile repair kiosk");
  assert.equal(
    findCategorySuggestions("Mobile repair kiosk", businessTypes).length,
    0,
  );
});
