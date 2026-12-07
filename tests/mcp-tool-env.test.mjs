// The MCP route hands tools a reduced env. lead_search_run needs LEAD_SEARCH_API_ENABLED to reach them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);
const { toolEnv } = await import("../src/lib/mcp/tool-env.js");
const { runTool } = await import("../src/lib/mcp/runner.js");
const { tools, getTool } = await import("../src/lib/mcp/tools/index.js");

const SEARCH = { city: "Pune", category: "Restaurants" };
const USAGE_OK = { status: 200, body: { used: 10, limit: 230, level: "ok" } };

function ctxFor(env) {
  const store = new Map();
  return {
    userId: "user-1",
    clientId: "client-1",
    env: toolEnv(env),
    deps: {
      confirmStore: {
        async insert(row) {
          store.set(row.token_hash, { ...row });
        },
        async find(tokenHash) {
          const row = store.get(tokenHash);
          return row ? { ...row } : null;
        },
        async claim(tokenHash, nowIso) {
          const row = store.get(tokenHash);
          if (!row || row.used_at !== null) return false;
          if (!(new Date(row.expires_at) > new Date(nowIso))) return false;
          row.used_at = nowIso;
          return true;
        },
      },
      auditStore: { async insert() {} },
      now: () => new Date(),
      rateLimiter: { check: () => true },
      read: {
        async leadSearchUsage() {
          return USAGE_OK;
        },
      },
      write: {
        async createLeadSearch() {
          return { status: 201, body: { id: 1, status: "queued" } };
        },
      },
    },
  };
}

test("toolEnv passes only the two flags, never secrets", () => {
  const e = toolEnv({
    MCP_WRITES_ENABLED: "true",
    LEAD_SEARCH_API_ENABLED: "true",
    SUPABASE_SERVICE_ROLE_KEY: "secret",
    MCP_ENABLED: "true",
  });
  assert.deepEqual(Object.keys(e).sort(), [
    "LEAD_SEARCH_API_ENABLED",
    "MCP_WRITES_ENABLED",
  ]);
  assert.equal(e.LEAD_SEARCH_API_ENABLED, "true");
});

test("toolEnv: flag absent or not exactly 'true' is not passed as enabled", () => {
  for (const v of [undefined, "false", "TRUE", "1", ""]) {
    const e = toolEnv({
      MCP_WRITES_ENABLED: "true",
      LEAD_SEARCH_API_ENABLED: v,
    });
    assert.notEqual(e.LEAD_SEARCH_API_ENABLED, "true", String(v));
  }
});

test("lead_search_run preview works when LEAD_SEARCH_API_ENABLED is true (through route env)", async () => {
  const ctx = ctxFor({
    MCP_WRITES_ENABLED: "true",
    LEAD_SEARCH_API_ENABLED: "true",
  });
  const r = await runTool(getTool("lead_search_run"), SEARCH, ctx);
  assert.equal(r.error, undefined, JSON.stringify(r));
  assert.equal(typeof r.confirm_token, "string");
});

test("lead_search_run preview keeps the disabled error when the flag is false or absent", async () => {
  for (const v of [undefined, "false"]) {
    const ctx = ctxFor({
      MCP_WRITES_ENABLED: "true",
      LEAD_SEARCH_API_ENABLED: v,
    });
    const r = await runTool(getTool("lead_search_run"), SEARCH, ctx);
    assert.equal(r.error, "Lead search creation is disabled.", String(v));
    assert.equal("confirm_token" in r, false);
  }
});

test("route builds tool env with toolEnv (guards against the reduced-env regression)", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile("app/api/mcp/route.ts", "utf8");
  assert.match(src, /toolEnv\(env\)/);
  assert.equal(tools.length > 0, true);
});
