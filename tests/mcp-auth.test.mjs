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

// Unsigned JWT-shaped token: the fake server "validates" it; the factory only decodes the payload.
function jwt(payload) {
  const part = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${part({ alg: "ES256", typ: "JWT" })}.${part(payload)}.sig`;
}

// Hand-written fake of the parts of supabase-js the factory uses. No getClaims on purpose:
// calling it would throw, proving the factory never uses it.
function fakeSupabase({ user = { data: { user: { id: "user-1" } }, error: null }, role } = {}) {
  const seen = { tokens: [], table: null, select: null, eq: null };
  return {
    seen,
    auth: {
      getUser: async (token) => {
        seen.tokens.push(token);
        return user;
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

async function gate(sb, token) {
  return verifyMcpRequest(req(`Bearer ${token}`), {
    env: ENABLED,
    ...createSupabaseAuthDeps(sb),
  });
}

test("env undefined returns 503", async () => {
  const res = await verifyMcpRequest(req("Bearer tok"), {
    ...deps(),
    env: undefined,
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 503);
});

test("factory: getUser ok with matching sub passes the gate", async () => {
  const token = jwt(OAUTH_CLAIMS);
  const sb = fakeSupabase({ role: { data: { role: "superadmin" }, error: null } });
  assert.deepEqual(await createSupabaseAuthDeps(sb).verifyJwt(token), OAUTH_CLAIMS);
  const res = await gate(sb, token);
  assert.deepEqual(res, { ok: true, userId: "user-1", clientId: "client-abc" });
  assert.deepEqual(sb.seen.tokens, [token, token]);
});

test("factory: getUser error or no user returns null and gate 401", async () => {
  for (const user of [
    { data: { user: null }, error: { message: "session revoked" } },
    { data: { user: null }, error: null },
    { data: null, error: null },
  ]) {
    const sb = fakeSupabase({ user, role: { data: { role: "superadmin" }, error: null } });
    const token = jwt(OAUTH_CLAIMS);
    assert.equal(await createSupabaseAuthDeps(sb).verifyJwt(token), null);
    const res = await gate(sb, token);
    assert.equal(res.ok, false);
    assert.equal(res.status, 401);
    assert.equal(sb.seen.table, null);
  }
});

test("factory: sub not matching user.id returns 401", async () => {
  const sb = fakeSupabase({
    user: { data: { user: { id: "someone-else" } }, error: null },
    role: { data: { role: "superadmin" }, error: null },
  });
  const res = await gate(sb, jwt(OAUTH_CLAIMS));
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
});

test("factory: malformed token returns 401", async () => {
  const b64 = (s) => Buffer.from(s).toString("base64url");
  for (const token of [
    "onlyone",
    "two.parts",
    "a.b.c.d",
    `h.${b64("not json")}.s`,
    "h.%%%.s",
    `h.${b64("null")}.s`,
  ]) {
    const sb = fakeSupabase({ role: { data: { role: "superadmin" }, error: null } });
    assert.equal(await createSupabaseAuthDeps(sb).verifyJwt(token), null, token);
    const res = await gate(sb, token);
    assert.equal(res.status, 401, token);
  }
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
