import test from "node:test";
import assert from "node:assert/strict";
import {
  publicOrigin,
  protectedResourceMetadata,
  gateMcpRequest,
} from "../src/lib/mcp/http.js";

const SUPA = "https://abc.supabase.co";
const LOCAL = "https://localhost:3100/api/mcp";

function ctx(env = {}, headers = {}, url = LOCAL) {
  return { env, headers: new Headers(headers), url };
}

function meta(env, headers, url) {
  const c = ctx({ NEXT_PUBLIC_SUPABASE_URL: SUPA, ...env }, headers, url);
  return protectedResourceMetadata(c);
}

test("MCP_PUBLIC_ORIGIN wins, trailing slash trimmed, forwarded headers ignored", () => {
  const m = meta(
    { MCP_PUBLIC_ORIGIN: "https://pub.example.com/" },
    { "x-forwarded-host": "evil.example", "x-forwarded-proto": "http" },
  );
  assert.equal(m.resource, "https://pub.example.com/api/mcp");
});

test("forwarded proto+host used when env unset (metadata and WWW-Authenticate)", async () => {
  const headers = {
    "x-forwarded-proto": "https",
    "x-forwarded-host": "tunnel.example",
  };
  assert.equal(meta({}, headers).resource, "https://tunnel.example/api/mcp");

  const res = await gateMcpRequest(
    new Request(LOCAL, { method: "POST", headers }),
    {
      env: { MCP_ENABLED: "true", MCP_PUBLIC_ORIGIN: undefined },
      verifyJwt: async () => null,
      getRole: async () => null,
    },
  );
  assert.equal(res.status, 401);
  assert.equal(
    res.headers.get("www-authenticate"),
    'Bearer resource_metadata="https://tunnel.example/.well-known/oauth-protected-resource"',
  );
});

test("WWW-Authenticate honours MCP_PUBLIC_ORIGIN over forwarded host", async () => {
  const res = await gateMcpRequest(
    new Request(LOCAL, {
      method: "POST",
      headers: { "x-forwarded-host": "evil.example" },
    }),
    {
      env: {
        MCP_ENABLED: "true",
        MCP_PUBLIC_ORIGIN: "https://pub.example.com",
      },
      verifyJwt: async () => null,
      getRole: async () => null,
    },
  );
  assert.equal(
    res.headers.get("www-authenticate"),
    'Bearer resource_metadata="https://pub.example.com/.well-known/oauth-protected-resource"',
  );
});

test("comma-separated forwarded values: first wins", () => {
  const m = meta(
    {},
    {
      "x-forwarded-proto": "https, http",
      "x-forwarded-host": "a.example, b.example",
    },
  );
  assert.equal(m.resource, "https://a.example/api/mcp");
});

test("no env, no forwarded headers: request URL origin", () => {
  assert.equal(publicOrigin(ctx()), "https://localhost:3100");
  assert.equal(meta({}, {}).resource, "https://localhost:3100/api/mcp");
});

test("only one forwarded header present: falls back to request URL origin", () => {
  assert.equal(
    publicOrigin(ctx({}, { "x-forwarded-host": "tunnel.example" })),
    "https://localhost:3100",
  );
});

test("malformed MCP_PUBLIC_ORIGIN fails closed", () => {
  for (const bad of ["not a url", "ftp://x", "https://"]) {
    const env = { MCP_PUBLIC_ORIGIN: bad };
    assert.equal(publicOrigin(ctx(env)), null, bad);
    assert.equal(meta(env, {}), null, bad);
  }
});

test("malformed forwarded host fails closed", () => {
  assert.equal(
    publicOrigin(
      ctx({}, { "x-forwarded-proto": "https", "x-forwarded-host": "a b/c" }),
    ),
    null,
  );
});
