import { test } from "node:test";
import assert from "node:assert/strict";
import {
  verifyMcpRequest,
  createSupabaseAuthDeps,
} from "../src/lib/mcp/auth.js";

const ENABLED = { MCP_ENABLED: "true" };
const OAUTH_CLAIMS = { sub: "user-1", client_id: "client-abc" };

function req(authorization) {
  const headers = authorization ? { authorization } : {};
  return new Request("https://example.test/api/mcp", { headers });
}

// Deps with call tracking. claims: what verifyJwt returns; role: what getRole returns.
function deps({ env = ENABLED, claims = OAUTH_CLAIMS, role = "superadmin" } = {}) {
  const calls = { verifyJwt: [], getRole: [] };
  return {
    calls,
    env,
    verifyJwt: async (token) => {
      calls.verifyJwt.push(token);
      return typeof claims === "function" ? claims(token) : claims;
    },
    getRole: async (userId) => {
      calls.getRole.push(userId);
      return typeof role === "function" ? role(userId) : role;
    },
  };
}

test("MCP_ENABLED unset returns 503 before reading anything", async () => {
  const d = deps({ env: {} });
  const res = await verifyMcpRequest(req("Bearer tok"), d);
  assert.equal(res.ok, false);
  assert.equal(res.status, 503);
  assert.equal(d.calls.verifyJwt.length, 0);
});

test('MCP_ENABLED "TRUE" or "true\\n" returns 503', async () => {
  for (const value of ["TRUE", "true\n", " true", "1"]) {
    const res = await verifyMcpRequest(
      req("Bearer tok"),
      deps({ env: { MCP_ENABLED: value } }),
    );
    assert.equal(res.ok, false);
    assert.equal(res.status, 503, `value ${JSON.stringify(value)}`);
  }
});

test("no Authorization header returns 401", async () => {
  const d = deps();
  const res = await verifyMcpRequest(req(), d);
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
  assert.equal(d.calls.verifyJwt.length, 0);
});

test("non-Bearer scheme or empty token returns 401", async () => {
  for (const header of ["Basic abc", "Bearer", "Bearer   ", "tok"]) {
    const d = deps();
    const res = await verifyMcpRequest(req(header), d);
    assert.equal(res.ok, false);
    assert.equal(res.status, 401, header);
    assert.equal(d.calls.verifyJwt.length, 0, header);
  }
});

test("Bearer scheme is case-insensitive", async () => {
  const d = deps();
  const res = await verifyMcpRequest(req("bEaReR tok-1"), d);
  assert.equal(res.ok, true);
  assert.deepEqual(d.calls.verifyJwt, ["tok-1"]);
});

test("invalid JWT returns 401", async () => {
  const d = deps({ claims: null });
  const res = await verifyMcpRequest(req("Bearer bad"), d);
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
  assert.equal(d.calls.getRole.length, 0);
});

test("verifyJwt throwing returns 401 without leaking the error", async () => {
  const d = deps({
    claims: () => {
      throw new Error("secret detail tok");
    },
  });
  const res = await verifyMcpRequest(req("Bearer tok"), d);
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
  assert.doesNotMatch(res.reason, /secret detail/);
});

test("valid JWT without client_id returns 401", async () => {
  for (const claims of [
    { sub: "user-1" },
    { sub: "user-1", client_id: "" },
    { sub: "user-1", client_id: 123 },
  ]) {
    const d = deps({ claims });
    const res = await verifyMcpRequest(req("Bearer tok"), d);
    assert.equal(res.ok, false);
    assert.equal(res.status, 401);
    assert.equal(d.calls.getRole.length, 0);
  }
});

test("valid JWT without sub returns 401", async () => {
  const d = deps({ claims: { client_id: "client-abc" } });
  const res = await verifyMcpRequest(req("Bearer tok"), d);
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
  assert.equal(d.calls.getRole.length, 0);
});

test("valid OAuth JWT with role admin returns 403", async () => {
  const res = await verifyMcpRequest(req("Bearer tok"), deps({ role: "admin" }));
  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
});

test("valid OAuth JWT with no role row returns 403", async () => {
  const res = await verifyMcpRequest(req("Bearer tok"), deps({ role: null }));
  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
});

test("getRole throwing returns 503", async () => {
  const d = deps({
    role: () => {
      throw new Error("db down");
    },
  });
  const res = await verifyMcpRequest(req("Bearer tok"), d);
  assert.equal(res.ok, false);
  assert.equal(res.status, 503);
  assert.doesNotMatch(res.reason, /db down/);
});

test("valid OAuth JWT with role superadmin returns ok", async () => {
  const d = deps();
  const res = await verifyMcpRequest(req("Bearer tok-1"), d);
  assert.deepEqual(res, { ok: true, userId: "user-1", clientId: "client-abc" });
  assert.deepEqual(d.calls.getRole, ["user-1"]);
});

// Hand-written fake of the parts of supabase-js the factory uses.
function fakeSupabase({ claims, role }) {
  const seen = { token: null, table: null, select: null, eq: null };
  return {
    seen,
    auth: {
      getClaims: async (token) => {
        seen.token = token;
        if (claims instanceof Error) throw claims;
        return claims;
      },
    },
    from(table) {
      seen.table = table;
      return {
        select(cols) {
          seen.select = cols;
          return {
            eq(col, val) {
              seen.eq = [col, val];
              return { maybeSingle: async () => role };
            },
          };
        },
      };
    },
  };
}

test("createSupabaseAuthDeps.verifyJwt returns claims or null", async () => {
  const ok = fakeSupabase({
    claims: { data: { claims: OAUTH_CLAIMS }, error: null },
  });
  assert.deepEqual(await createSupabaseAuthDeps(ok).verifyJwt("t"), OAUTH_CLAIMS);
  assert.equal(ok.seen.token, "t");

  const err = fakeSupabase({
    claims: { data: null, error: { message: "bad jwt" } },
  });
  assert.equal(await createSupabaseAuthDeps(err).verifyJwt("t"), null);

  const empty = fakeSupabase({ claims: { data: null, error: null } });
  assert.equal(await createSupabaseAuthDeps(empty).verifyJwt("t"), null);
});

test("createSupabaseAuthDeps.getRole reads user_roles", async () => {
  const sb = fakeSupabase({ role: { data: { role: "superadmin" }, error: null } });
  assert.equal(await createSupabaseAuthDeps(sb).getRole("user-1"), "superadmin");
  assert.equal(sb.seen.table, "user_roles");
  assert.equal(sb.seen.select, "role");
  assert.deepEqual(sb.seen.eq, ["user_id", "user-1"]);

  const none = fakeSupabase({ role: { data: null, error: null } });
  assert.equal(await createSupabaseAuthDeps(none).getRole("user-1"), null);

  const broken = fakeSupabase({ role: { data: null, error: { message: "x" } } });
  await assert.rejects(createSupabaseAuthDeps(broken).getRole("user-1"));
});

test("factory deps plug into verifyMcpRequest end to end", async () => {
  const sb = fakeSupabase({
    claims: { data: { claims: OAUTH_CLAIMS }, error: null },
    role: { data: { role: "superadmin" }, error: null },
  });
  const res = await verifyMcpRequest(req("Bearer tok"), {
    env: ENABLED,
    ...createSupabaseAuthDeps(sb),
  });
  assert.deepEqual(res, { ok: true, userId: "user-1", clientId: "client-abc" });
});
