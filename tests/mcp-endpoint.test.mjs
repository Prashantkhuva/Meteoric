import test from "node:test";
import assert from "node:assert/strict";
import {
  protectedResourceMetadata,
  gateMcpRequest,
  toMcpResult,
  registerMcpTools,
} from "../src/lib/mcp/http.js";
import { z } from "zod";

const ORIGIN = "https://withmeteoric.com";
const SUPA = "https://abc.supabase.co";

function req(headers = {}) {
  return new Request(`${ORIGIN}/api/mcp`, { method: "POST", headers });
}

function deps({ env = { MCP_ENABLED: "true" }, claims, role } = {}) {
  const calls = { verifyJwt: 0, getRole: 0 };
  return {
    calls,
    deps: {
      env,
      verifyJwt: async () => {
        calls.verifyJwt++;
        return claims ?? null;
      },
      getRole: async () => {
        calls.getRole++;
        return role ?? null;
      },
    },
  };
}

test("metadata built from env", () => {
  assert.deepEqual(
    protectedResourceMetadata({
      env: { NEXT_PUBLIC_SUPABASE_URL: SUPA },
      url: `${ORIGIN}/x`,
    }),
    {
      resource: `${ORIGIN}/api/mcp`,
      authorization_servers: [`${SUPA}/auth/v1`],
      bearer_methods_supported: ["header"],
    },
  );
});

test("metadata trims trailing slashes from Supabase URL", () => {
  const meta = protectedResourceMetadata({
    env: { NEXT_PUBLIC_SUPABASE_URL: `${SUPA}//` },
    url: `${ORIGIN}/x`,
  });
  assert.deepEqual(meta.authorization_servers, [`${SUPA}/auth/v1`]);
});

test("metadata is null when Supabase URL missing", () => {
  assert.equal(
    protectedResourceMetadata({ env: {}, url: `${ORIGIN}/x` }),
    null,
  );
});

test("MCP_ENABLED unset -> 503, no auth deps called", async () => {
  const { deps: d, calls } = deps({ env: {} });
  const res = await gateMcpRequest(req({ authorization: "Bearer x" }), d);
  assert.ok(res instanceof Response);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: "MCP disabled" });
  assert.equal(res.headers.get("www-authenticate"), null);
  assert.deepEqual(calls, { verifyJwt: 0, getRole: 0 });
});

test("no token -> 401 with WWW-Authenticate resource_metadata", async () => {
  const { deps: d } = deps();
  const res = await gateMcpRequest(req(), d);
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: "Missing bearer token" });
  assert.equal(
    res.headers.get("www-authenticate"),
    `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource"`,
  );
});

test("non-superadmin -> 403 without WWW-Authenticate", async () => {
  const { deps: d } = deps({
    claims: { sub: "u1", client_id: "c1" },
    role: "admin",
  });
  const res = await gateMcpRequest(req({ authorization: "Bearer t" }), d);
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: "Forbidden" });
  assert.equal(res.headers.get("www-authenticate"), null);
});

test("superadmin -> ids", async () => {
  const { deps: d } = deps({
    claims: { sub: "u1", client_id: "c1" },
    role: "superadmin",
  });
  const res = await gateMcpRequest(req({ authorization: "Bearer t" }), d);
  assert.deepEqual(res, { userId: "u1", clientId: "c1" });
});

test("toMcpResult: text content, isError on error key", () => {
  assert.deepEqual(toMcpResult({ a: 1 }), {
    content: [{ type: "text", text: '{"a":1}' }],
  });
  assert.deepEqual(toMcpResult({ error: "x", code: "y" }), {
    content: [{ type: "text", text: '{"error":"x","code":"y"}' }],
    isError: true,
  });
});

test("toMcpResult: undefined result becomes null text", () => {
  assert.deepEqual(toMcpResult(undefined), {
    content: [{ type: "text", text: "null" }],
  });
});

function fakeServer() {
  const registered = new Map();
  return {
    registered,
    registerTool(name, config, cb) {
      registered.set(name, { config, cb });
    },
  };
}

test("registerMcpTools wires every tool to runTool with ctx", async () => {
  const read = {
    name: "r",
    tier: "read",
    description: "d",
    inputSchema: z.object({ id: z.number() }),
  };
  const confirm = {
    name: "c",
    tier: "confirm",
    description: "d",
    inputSchema: z.object({ id: z.number() }),
  };
  const bare = { name: "b", tier: "change", description: "d" };
  const server = fakeServer();
  const calls = [];
  const ctx = { userId: "u1" };
  registerMcpTools(server, [read, confirm, bare], {
    ctx,
    runTool: async (tool, args, c) => {
      calls.push([tool.name, args, c]);
      return tool.name === "b" ? undefined : { ok: 1 };
    },
  });

  assert.deepEqual([...server.registered.keys()], ["r", "c", "b"]);
  assert.equal(
    server.registered.get("r").config.annotations.readOnlyHint,
    true,
  );
  assert.equal(
    server.registered.get("c").config.annotations.destructiveHint,
    true,
  );
  // confirm_token must survive SDK validation for confirm-tier tools.
  const cSchema = server.registered.get("c").config.inputSchema;
  assert.deepEqual(cSchema.parse({ id: 1, confirm_token: "t" }), {
    id: 1,
    confirm_token: "t",
  });
  // tool without a schema still gets an object schema so args reach runTool.
  assert.deepEqual(server.registered.get("b").config.inputSchema.parse({}), {});

  const out = await server.registered.get("r").cb({ id: 1 }, {});
  assert.deepEqual(out, { content: [{ type: "text", text: '{"ok":1}' }] });
  assert.deepEqual(calls[0], ["r", { id: 1 }, ctx]);

  const bareOut = await server.registered.get("b").cb({}, {});
  assert.deepEqual(bareOut, { content: [{ type: "text", text: "null" }] });
});
