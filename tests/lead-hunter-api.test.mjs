import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  roleAllowed,
  createEnabled,
  getUsage,
  getJob,
  listJobs,
  createJob,
  searchCitiesApi,
  searchCategoriesApi,
  LEAD_SEARCH_JOB_LIMIT,
} from "../src/lib/lead-hunter/api.js";
import { SEARCH_MONTHLY_LIMIT } from "../src/lib/lead-hunter/search.js";

const ENABLED = { LEAD_SEARCH_API_ENABLED: "true" };
const cities = JSON.parse(
  readFileSync(
    new URL("../src/lib/lead-hunter/data/world-cities.json", import.meta.url),
    "utf8",
  ),
);
const categories = JSON.parse(
  readFileSync(
    new URL("../src/lib/lead-hunter/data/business-types.json", import.meta.url),
    "utf8",
  ),
);

// Fake user-scoped client. usage: { data, error } for lh_search_usage; jobs: { data, error } for search_jobs list;
// insert: { data, error } for the insert. Records every insert row and the list limit.
function fakeSupabase({
  usage = { data: { calls: 0 }, error: null },
  jobs = { data: [], error: null },
  insert = { data: { id: 42, status: "pending" }, error: null },
} = {}) {
  const inserts = [];
  const seen = { limit: null };
  return {
    inserts,
    seen,
    from(table) {
      if (table === "lh_search_usage") {
        const b = {
          select: () => b,
          eq: () => b,
          maybeSingle: async () => usage,
        };
        return b;
      }
      if (table === "search_jobs") {
        const b = {
          select: () => b,
          order: () => b,
          limit: async (n) => {
            seen.limit = n;
            return jobs;
          },
          insert: (row) => {
            inserts.push(row);
            return { select: () => ({ single: async () => insert }) };
          },
        };
        return b;
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
}

test("role gate: only superadmin and admin", () => {
  assert.equal(roleAllowed({ role: "superadmin" }), true);
  assert.equal(roleAllowed({ role: "admin" }), true);
  assert.equal(roleAllowed({ role: "user" }), false);
  assert.equal(roleAllowed(null), false);
});

test("create switch: only the exact string true enables writes", () => {
  assert.equal(createEnabled({ LEAD_SEARCH_API_ENABLED: "true" }), true);
  assert.equal(createEnabled({ LEAD_SEARCH_API_ENABLED: "TRUE" }), false);
  assert.equal(createEnabled({ LEAD_SEARCH_API_ENABLED: "1" }), false);
  assert.equal(createEnabled({}), false);
});

test("POST jobs: switch off returns 503 and inserts nothing", async () => {
  const db = fakeSupabase();
  const r = await createJob(db, { city: "Rajkot", category: "Clinic" }, {});
  assert.equal(r.status, 503);
  assert.equal(db.inserts.length, 0);
});

test("POST jobs: invalid input returns 400 and inserts nothing", async () => {
  const db = fakeSupabase();
  const r = await createJob(db, { city: "R", category: "Clinic" }, ENABLED);
  assert.equal(r.status, 400);
  assert.equal(db.inserts.length, 0);
});

test("POST jobs: budget blocked returns 429 and inserts nothing", async () => {
  const db = fakeSupabase({
    usage: { data: { calls: SEARCH_MONTHLY_LIMIT }, error: null },
  });
  const r = await createJob(
    db,
    { city: "Rajkot", category: "Clinic" },
    ENABLED,
  );
  assert.equal(r.status, 429);
  assert.equal(db.inserts.length, 0);
});

test("POST jobs: budget unreadable fails closed with 503", async () => {
  const db = fakeSupabase({
    usage: { data: null, error: { message: "denied" } },
  });
  const r = await createJob(
    db,
    { city: "Rajkot", category: "Clinic" },
    ENABLED,
  );
  assert.equal(r.status, 503);
  assert.equal(db.inserts.length, 0);
});

test("POST jobs: inserts only the request columns and returns 201", async () => {
  const db = fakeSupabase();
  const r = await createJob(
    db,
    {
      city: "  Rajkot  ",
      category: "Dental   clinic",
      maxResults: "10",
      forceRefresh: true,
      status: "done",
    },
    ENABLED,
  );
  assert.equal(r.status, 201);
  assert.deepEqual(r.body, { id: 42, status: "pending" });
  assert.deepEqual(db.inserts, [
    {
      city: "Rajkot",
      category: "Dental clinic",
      query: "Dental clinic",
      max_results: 10,
      force_refresh: true,
    },
  ]);
});

test("POST jobs: insert error returns 500", async () => {
  const db = fakeSupabase({
    insert: { data: null, error: { message: "policy" } },
  });
  const r = await createJob(
    db,
    { city: "Rajkot", category: "Clinic" },
    ENABLED,
  );
  assert.equal(r.status, 500);
});

test("GET usage: returns budget state, read error returns 500", async () => {
  const ok = await getUsage(
    fakeSupabase({ usage: { data: { calls: 230 }, error: null } }),
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.body.level, "blocked");
  assert.equal(ok.body.limit, SEARCH_MONTHLY_LIMIT);
  const bad = await getUsage(
    fakeSupabase({ usage: { data: null, error: { message: "x" } } }),
  );
  assert.equal(bad.status, 500);
});

test("GET jobs: asks for 15 rows and returns them", async () => {
  const db = fakeSupabase({
    jobs: { data: [{ id: 1, city: "Rajkot" }], error: null },
  });
  const r = await listJobs(db);
  assert.equal(LEAD_SEARCH_JOB_LIMIT, 15);
  assert.equal(db.seen.limit, 15);
  assert.deepEqual(r.body, { jobs: [{ id: 1, city: "Rajkot" }] });
});

test("GET cities: under 2 characters returns empty list", () => {
  assert.deepEqual(searchCitiesApi("a", cities).body, { suggestions: [] });
  assert.deepEqual(searchCitiesApi("", cities).body, { suggestions: [] });
});

test("GET cities: 2-letter query finds Ahmedabad, capped at 8", () => {
  const { suggestions } = searchCitiesApi("ahm", cities).body;
  assert.ok(suggestions.length > 0 && suggestions.length <= 8);
  assert.ok(suggestions.some((s) => s.name === "Ahmedabad"));
});

test("GET categories: 1 letter returns empty, 3 letters finds Clinic", () => {
  assert.deepEqual(searchCategoriesApi("c", categories).body, {
    suggestions: [],
  });
  const { suggestions } = searchCategoriesApi("cli", categories).body;
  assert.ok(suggestions.includes("Clinic"));
});

function jobGetClient(result) {
  const seen = { table: null, cols: null, eq: null };
  const b = {
    select: (c) => {
      seen.cols = c;
      return b;
    },
    eq: (col, val) => {
      seen.eq = [col, val];
      return b;
    },
    maybeSingle: async () => result,
  };
  return { seen, from: (t) => ((seen.table = t), b) };
}

test("GET job: reads one row by id with the list columns", async () => {
  const row = { id: 7, city: "Rajkot", status: "done" };
  const c = jobGetClient({ data: row, error: null });
  const r = await getJob(c, 7);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { job: row });
  assert.equal(c.seen.table, "search_jobs");
  assert.deepEqual(c.seen.eq, ["id", 7]);
  assert.match(c.seen.cols, /result_count/);
});

test("GET job: missing row returns 404, read error returns 500", async () => {
  const none = await getJob(jobGetClient({ data: null, error: null }), 9);
  assert.equal(none.status, 404);
  const bad = await getJob(
    jobGetClient({ data: null, error: { message: "boom" } }),
    9,
  );
  assert.equal(bad.status, 500);
  assert.equal(bad.body.error, "Could not load search.");
});
