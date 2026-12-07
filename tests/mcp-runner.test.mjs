import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defineTool,
  runTool,
  createRateLimiter,
} from "../src/lib/mcp/runner.js";
import { hashArgs } from "../src/lib/mcp/confirm.js";
import { tools, getTool, buildRegistry } from "../src/lib/mcp/tools/index.js";

const T0 = new Date("2026-12-05T10:00:00.000Z");
const USER = "user-1";
const CLIENT = "client-1";

// In-memory double of mcp_confirm_tokens with the same claim semantics.
function confirmStore() {
  const rows = new Map();
  return {
    rows,
    async insert(row) {
      rows.set(row.token_hash, { ...row });
    },
    async find(tokenHash) {
      const row = rows.get(tokenHash);
      return row ? { ...row } : null;
    },
    async claim(tokenHash, nowIso) {
      const row = rows.get(tokenHash);
      if (!row || row.used_at !== null) return false;
      if (!(new Date(row.expires_at) > new Date(nowIso))) return false;
      row.used_at = nowIso;
      return true;
    },
  };
}

function auditStore() {
  const rows = [];
  return {
    rows,
    async insert(row) {
      rows.push(row);
    },
  };
}

function makeCtx({ writes = "true", clock, limiter } = {}) {
  let t = clock ?? T0.getTime();
  const deps = {
    confirmStore: confirmStore(),
    auditStore: auditStore(),
    now: () => new Date(t),
    rateLimiter: limiter ?? createRateLimiter(),
  };
  return {
    ctx: {
      userId: USER,
      clientId: CLIENT,
      env: { MCP_WRITES_ENABLED: writes },
      deps,
    },
    deps,
    advance: (ms) => {
      t += ms;
    },
  };
}

function spy(result = { ok: true }) {
  const calls = [];
  const fn = async (...a) => {
    calls.push(a);
    return typeof result === "function" ? result(...a) : result;
  };
  fn.calls = calls;
  return fn;
}

const readTool = (handler = spy({ rows: [] })) =>
  defineTool({
    name: "list_leads",
    tier: "read",
    description: "d",
    inputSchema: {},
    handler,
  });
const changeTool = (handler = spy()) =>
  defineTool({
    name: "update_lead",
    tier: "change",
    description: "d",
    inputSchema: {},
    handler,
  });
const confirmTool = (
  handler = spy({ sent: true }),
  preview = spy({ will: "send" }),
) =>
  defineTool({
    name: "send_invoice",
    tier: "confirm",
    description: "d",
    inputSchema: {},
    handler,
    preview,
  });

// defineTool

test("defineTool returns a frozen tool", () => {
  const t = readTool();
  assert.equal(t.name, "list_leads");
  assert.equal(t.tier, "read");
  assert.ok(Object.isFrozen(t));
});

test("defineTool rejects invalid definitions", () => {
  const h = async () => ({});
  const bad = [
    { name: "", tier: "read", handler: h },
    { name: 5, tier: "read", handler: h },
    { name: "x", tier: "write", handler: h },
    { name: "x", tier: "read" },
    { name: "x", tier: "read", handler: "nope" },
    { name: "x", tier: "confirm", handler: h },
    { name: "x", tier: "confirm", handler: h, preview: {} },
  ];
  for (const def of bad) assert.throws(() => defineTool(def), TypeError);
});

// tiers + writes gate

test("read tool runs with writes disabled", async () => {
  const handler = spy({ rows: [1] });
  const { ctx, deps } = makeCtx({ writes: "false" });
  const res = await runTool(readTool(handler), { q: 1 }, ctx);
  assert.deepEqual(res, { rows: [1] });
  assert.equal(handler.calls.length, 1);
  assert.deepEqual(handler.calls[0][0], { q: 1 });
  assert.equal(handler.calls[0][1], ctx);
  assert.equal(deps.auditStore.rows.length, 1);
  assert.equal(deps.auditStore.rows[0].outcome, "ok");
  assert.equal(deps.auditStore.rows[0].tier, "read");
  assert.equal(deps.auditStore.rows[0].tool, "list_leads");
  assert.equal(deps.auditStore.rows[0].user_id, USER);
  assert.equal(deps.auditStore.rows[0].client_id, CLIENT);
});

test("change tool blocked with writes disabled", async () => {
  const handler = spy();
  const { ctx, deps } = makeCtx({ writes: "false" });
  const res = await runTool(changeTool(handler), {}, ctx);
  assert.deepEqual(res, { error: "writes disabled", code: "writes_disabled" });
  assert.equal(handler.calls.length, 0);
  assert.equal(deps.auditStore.rows.length, 1);
  assert.equal(deps.auditStore.rows[0].outcome, "rejected");
  assert.equal(deps.auditStore.rows[0].tier, "change");
});

test("writes gate needs exact string 'true'", async () => {
  for (const writes of ["TRUE", "1", "yes", "", null]) {
    const handler = spy();
    const { ctx } = makeCtx({ writes });
    const res = await runTool(changeTool(handler), {}, ctx);
    assert.equal(res.code, "writes_disabled");
    assert.equal(handler.calls.length, 0);
  }
  const handler = spy({ done: 1 });
  const { ctx, deps } = makeCtx({ writes: "true" });
  assert.deepEqual(await runTool(changeTool(handler), {}, ctx), { done: 1 });
  assert.equal(deps.auditStore.rows[0].outcome, "ok");
});

test("confirm tool blocked with writes disabled, preview not called", async () => {
  const handler = spy();
  const preview = spy();
  const { ctx, deps } = makeCtx({ writes: "false" });
  const res = await runTool(confirmTool(handler, preview), { id: 1 }, ctx);
  assert.equal(res.code, "writes_disabled");
  assert.equal(handler.calls.length, 0);
  assert.equal(preview.calls.length, 0);
  assert.equal(deps.auditStore.rows[0].outcome, "rejected");
});

// confirm flow

test("confirm tool first call returns preview and does not call handler", async () => {
  const handler = spy();
  const preview = spy({ to: "a@b.c" });
  const { ctx, deps } = makeCtx();
  const res = await runTool(confirmTool(handler, preview), { id: 7 }, ctx);
  assert.deepEqual(res.preview, { to: "a@b.c" });
  assert.equal(typeof res.confirm_token, "string");
  assert.equal(res.expires_at, new Date(T0.getTime() + 600000).toISOString());
  assert.equal(handler.calls.length, 0);
  assert.equal(preview.calls.length, 1);
  assert.deepEqual(preview.calls[0][0], { id: 7 });
  assert.equal(deps.auditStore.rows.length, 1);
  assert.equal(deps.auditStore.rows[0].outcome, "confirm_issued");
  assert.equal(deps.auditStore.rows[0].tier, "confirm");
});

test("second call with valid token calls handler once", async () => {
  const handler = spy({ sent: true });
  const tool = confirmTool(handler);
  const { ctx, deps } = makeCtx();
  const first = await runTool(tool, { id: 7 }, ctx);
  const second = await runTool(
    tool,
    { id: 7, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(second, { sent: true });
  assert.equal(handler.calls.length, 1);
  assert.deepEqual(handler.calls[0][0], { id: 7 });
  assert.deepEqual(
    deps.auditStore.rows.map((r) => r.outcome),
    ["confirm_issued", "confirm_used"],
  );

  // Reuse is rejected: single use.
  const third = await runTool(
    tool,
    { id: 7, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(third, {
    error: "Confirmation failed",
    code: "confirm_failed",
    reason: "used",
  });
  assert.equal(handler.calls.length, 1);
  assert.equal(deps.auditStore.rows[2].outcome, "rejected");
});

test("mismatched args do not call handler", async () => {
  const handler = spy();
  const tool = confirmTool(handler);
  const { ctx, deps } = makeCtx();
  const first = await runTool(tool, { id: 7 }, ctx);
  const res = await runTool(
    tool,
    { id: 8, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(res, {
    error: "Confirmation failed",
    code: "confirm_failed",
    reason: "mismatch",
  });
  assert.equal(handler.calls.length, 0);
  assert.equal(deps.auditStore.rows[1].outcome, "rejected");
});

test("unknown token does not call handler", async () => {
  const handler = spy();
  const { ctx, deps } = makeCtx();
  const res = await runTool(
    confirmTool(handler),
    { id: 7, confirm_token: "bogus" },
    ctx,
  );
  assert.equal(res.reason, "unknown");
  assert.equal(handler.calls.length, 0);
  assert.equal(deps.auditStore.rows[0].outcome, "rejected");
});

test("expired token does not call handler", async () => {
  const handler = spy();
  const tool = confirmTool(handler);
  const { ctx, advance } = makeCtx();
  const first = await runTool(tool, { id: 7 }, ctx);
  advance(10 * 60 * 1000);
  const res = await runTool(
    tool,
    { id: 7, confirm_token: first.confirm_token },
    ctx,
  );
  assert.equal(res.reason, "expired");
  assert.equal(handler.calls.length, 0);
});

test("confirm_token is stripped from args before hash, preview and handler", async () => {
  const handler = spy();
  const preview = spy({});
  const tool = confirmTool(handler, preview);
  const { ctx, deps } = makeCtx();
  const first = await runTool(tool, { id: 7 }, ctx);
  const [row] = [...deps.confirmStore.rows.values()];
  assert.equal(row.args_hash, hashArgs({ id: 7 }));
  await runTool(tool, { confirm_token: first.confirm_token, id: 7 }, ctx);
  assert.ok(!("confirm_token" in handler.calls[0][0]));
  assert.ok(!("confirm_token" in preview.calls[0][0]));
});

test("confirm_token is stripped for read/change tools too", async () => {
  const handler = spy();
  const { ctx } = makeCtx();
  await runTool(changeTool(handler), { a: 1, confirm_token: "x" }, ctx);
  assert.deepEqual(handler.calls[0][0], { a: 1 });
});

// errors

test("handler throw returns generic error without leaking message", async () => {
  const handler = async () => {
    throw new Error("relation public.secret_table does not exist");
  };
  const { ctx, deps } = makeCtx();
  const res = await runTool(readTool(handler), {}, ctx);
  assert.deepEqual(res, { error: "Tool failed", code: "tool_failed" });
  assert.ok(!JSON.stringify(res).includes("secret_table"));
  assert.equal(deps.auditStore.rows.length, 1);
  assert.equal(deps.auditStore.rows[0].outcome, "error");
});

test("preview throw returns tool_failed, audit error, no token issued", async () => {
  const preview = async () => {
    throw new Error("db down");
  };
  const { ctx, deps } = makeCtx();
  const res = await runTool(confirmTool(spy(), preview), { id: 1 }, ctx);
  assert.deepEqual(res, { error: "Tool failed", code: "tool_failed" });
  assert.equal(deps.confirmStore.rows.size, 0);
  assert.equal(deps.auditStore.rows[0].outcome, "error");
});

test("confirm store throw returns tool_failed", async () => {
  const handler = spy();
  const { ctx, deps } = makeCtx();
  deps.confirmStore.insert = async () => {
    throw new Error("Confirm token insert failed");
  };
  deps.confirmStore.find = async () => {
    throw new Error("Confirm token lookup failed");
  };
  const tool = confirmTool(handler);
  const a = await runTool(tool, { id: 1 }, ctx);
  const b = await runTool(tool, { id: 1, confirm_token: "t" }, ctx);
  assert.deepEqual(a, { error: "Tool failed", code: "tool_failed" });
  assert.deepEqual(b, { error: "Tool failed", code: "tool_failed" });
  assert.equal(handler.calls.length, 0);
  assert.deepEqual(
    deps.auditStore.rows.map((r) => r.outcome),
    ["error", "error"],
  );
});

test("handler { error } results pass through unchanged, audit ok", async () => {
  const { ctx, deps } = makeCtx();
  const res = await runTool(
    readTool(spy({ error: "Lead not found" })),
    {},
    ctx,
  );
  assert.deepEqual(res, { error: "Lead not found" });
  assert.equal(deps.auditStore.rows[0].outcome, "ok");
});

test("invalid args rejected before handler", async () => {
  for (const args of [[], null, "x", 5]) {
    const handler = spy();
    const { ctx, deps } = makeCtx();
    const res = await runTool(readTool(handler), args, ctx);
    assert.deepEqual(res, { error: "Invalid arguments", code: "invalid_args" });
    assert.equal(handler.calls.length, 0);
    assert.equal(deps.auditStore.rows.length, 1);
    assert.equal(deps.auditStore.rows[0].outcome, "rejected");
  }
});

test("undefined args treated as empty object", async () => {
  const handler = spy();
  const { ctx } = makeCtx();
  await runTool(readTool(handler), undefined, ctx);
  assert.deepEqual(handler.calls[0][0], {});
});

test("audit records duration from deps.now", async () => {
  const { ctx, deps, advance } = makeCtx();
  const handler = async () => {
    advance(250);
    return {};
  };
  await runTool(readTool(handler), {}, ctx);
  assert.equal(deps.auditStore.rows[0].duration_ms, 250);
});

test("audit redacts args", async () => {
  const { ctx, deps } = makeCtx();
  await runTool(readTool(), { api_key: "sk-123" }, ctx);
  assert.equal(deps.auditStore.rows[0].args_redacted.api_key, "[redacted]");
});

// rate limit

test("rate limit: call 61 within a minute errors, after window succeeds", async () => {
  const handler = spy();
  const tool = readTool(handler);
  const { ctx, deps, advance } = makeCtx();
  for (let i = 0; i < 60; i++) {
    const r = await runTool(tool, {}, ctx);
    assert.ok(!r.error, `call ${i + 1} should pass`);
    advance(500);
  }
  const blocked = await runTool(tool, {}, ctx);
  assert.deepEqual(blocked, {
    error: "Rate limit exceeded",
    code: "rate_limited",
  });
  assert.equal(handler.calls.length, 60);
  assert.equal(deps.auditStore.rows.at(-1).outcome, "rejected");
  assert.equal(deps.auditStore.rows.length, 61);

  advance(60000);
  const ok = await runTool(tool, {}, ctx);
  assert.ok(!ok.error);
  assert.equal(handler.calls.length, 61);
});

test("rate limiter is per user and sliding", () => {
  const rl = createRateLimiter({ limit: 2, windowMs: 1000 });
  assert.equal(rl.check("a", 0), true);
  assert.equal(rl.check("a", 500), true);
  assert.equal(rl.check("a", 900), false);
  assert.equal(rl.check("b", 900), true);
  assert.equal(rl.check("a", 1001), true); // call at 0 slid out
});

test("rate limit counts gated calls too", async () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 60000 });
  const { ctx } = makeCtx({ limiter, writes: "false" });
  await runTool(changeTool(), {}, ctx);
  const res = await runTool(readTool(), {}, ctx);
  assert.equal(res.code, "rate_limited");
});

// registry

test("tools registry starts empty and getTool returns null for unknown", () => {
  assert.ok(Array.isArray(tools));
  assert.equal(getTool("nope"), null);
});

test("buildRegistry finds tools and rejects duplicate names", () => {
  const a = readTool();
  const reg = buildRegistry([a]);
  assert.equal(reg.get("list_leads"), a);
  assert.throws(() => buildRegistry([a, readTool()]), /duplicate/i);
});

test("confirm handler returning { error } is audited as error, once, and returned unchanged", async () => {
  const result = { error: "Could not delete the lead." };
  const tool = confirmTool(spy(result));
  const { ctx, deps } = makeCtx();
  const first = await runTool(tool, { id: 7 }, ctx);
  const second = await runTool(
    tool,
    { id: 7, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(second, result);
  assert.deepEqual(
    deps.auditStore.rows.map((r) => r.outcome),
    ["confirm_issued", "error"],
  );
});

test("change-tier handler returning { error } is audited as error", async () => {
  const result = { error: "nope" };
  const tool = defineTool({
    name: "change_fail",
    tier: "change",
    inputSchema: {},
    handler: spy(result),
  });
  const { ctx, deps } = makeCtx();
  assert.deepEqual(await runTool(tool, {}, ctx), result);
  assert.deepEqual(
    deps.auditStore.rows.map((r) => r.outcome),
    ["error"],
  );
});
