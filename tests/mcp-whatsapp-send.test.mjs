import { test } from "node:test";
import assert from "node:assert/strict";
import { runTool, createRateLimiter } from "../src/lib/mcp/runner.js";
import { getTool } from "../src/lib/mcp/tools/index.js";

function confirmStore() {
  const rows = new Map();
  return {
    async insert(row) {
      rows.set(row.token_hash, { ...row });
    },
    async find(h) {
      const r = rows.get(h);
      return r ? { ...r } : null;
    },
    async claim(h, nowIso) {
      const r = rows.get(h);
      if (!r || r.used_at !== null) return false;
      if (!(new Date(r.expires_at) > new Date(nowIso))) return false;
      r.used_at = nowIso;
      return true;
    },
  };
}

function makeCtx({
  known = ["919876543210"],
  windowOpen = true,
  writes = "true",
  sendResult = { ok: true },
} = {}) {
  const calls = [];
  const ctx = {
    userId: "user-1",
    clientId: "client-1",
    env: { MCP_WRITES_ENABLED: writes },
    deps: {
      confirmStore: confirmStore(),
      auditStore: { async insert() {} },
      now: () => new Date("2026-12-26T10:00:00.000Z"),
      rateLimiter: createRateLimiter({ limit: 1000 }),
      read: {
        whatsappRecipient: async (to) => {
          calls.push(["whatsappRecipient", to]);
          const d = String(to).replace(/\D/g, "");
          const waId = d.length === 10 ? "91" + d : d;
          if (d.length < 10) return { error: "invalid" };
          return known.includes(waId) ? { waId } : { error: "unknown" };
        },
        whatsappWindow: async (n) => (
          calls.push(["whatsappWindow", n]),
          windowOpen
        ),
      },
      write: {
        sendWhatsapp: async (...a) => (
          calls.push(["sendWhatsapp", ...a]),
          sendResult
        ),
      },
    },
  };
  return { ctx, calls };
}

const tool = getTool("whatsapp_send");
const sends = (calls) => calls.filter(([n]) => n === "sendWhatsapp");

test("registered as a confirm tool", () => {
  assert.ok(tool);
  assert.equal(tool.tier, "confirm");
});

test("text: preview shows recipient and text, then token sends once", async () => {
  const { ctx, calls } = makeCtx();
  const args = { to: "+91 98765 43210", kind: "text", text: "Invoice sent" };
  const first = await runTool(tool, args, ctx);
  assert.ok(first.confirm_token, JSON.stringify(first));
  assert.match(JSON.stringify(first), /919876543210/);
  assert.match(JSON.stringify(first), /Invoice sent/);
  assert.equal(sends(calls).length, 0);
  const second = await runTool(
    tool,
    { ...args, confirm_token: first.confirm_token },
    ctx,
  );
  assert.equal(second.error, undefined, JSON.stringify(second));
  assert.equal(sends(calls).length, 1);
  assert.deepEqual(sends(calls)[0].slice(1), [
    { to: "919876543210", kind: "text", text: "Invoice sent" },
    "user-1",
  ]);
});

test("number that is not a lead or client is refused, no token", async () => {
  const { ctx, calls } = makeCtx({ known: [] });
  const r = await runTool(
    tool,
    { to: "9876543210", kind: "text", text: "hi" },
    ctx,
  );
  assert.match(r.error, /not a known lead or client/i);
  assert.equal(r.confirm_token, undefined);
  assert.equal(sends(calls).length, 0);
});

test("text with closed window is refused at preview", async () => {
  const { ctx, calls } = makeCtx({ windowOpen: false });
  const r = await runTool(
    tool,
    { to: "9876543210", kind: "text", text: "hi" },
    ctx,
  );
  assert.match(r.error, /24-hour window/i);
  assert.equal(r.confirm_token, undefined);
  assert.equal(sends(calls).length, 0);
});

test("template needs consent: true; preview warns it is paid", async () => {
  const { ctx, calls } = makeCtx({ windowOpen: false });
  const no = await runTool(tool, { to: "9876543210", kind: "template" }, ctx);
  assert.match(no.error, /consent/i);
  const ok = await runTool(
    tool,
    { to: "9876543210", kind: "template", consent: true },
    ctx,
  );
  assert.ok(ok.confirm_token);
  assert.match(JSON.stringify(ok), /charge|paid/i);
  assert.equal(sends(calls).length, 0);
});

test("invalid phone and missing text are refused", async () => {
  const { ctx } = makeCtx();
  assert.ok(
    (await runTool(tool, { to: "123", kind: "text", text: "hi" }, ctx)).error,
  );
  assert.ok(
    (await runTool(tool, { to: "9876543210", kind: "text" }, ctx)).error,
  );
});

test("window closed between preview and confirm: handler send is not trusted to bypass (action result error surfaces)", async () => {
  const { ctx } = makeCtx({
    sendResult: { ok: false, error: "24-hour window is closed." },
  });
  const args = { to: "9876543210", kind: "text", text: "hi" };
  const first = await runTool(tool, args, ctx);
  ctx.deps.read.whatsappWindow = async () => false;
  const second = await runTool(
    tool,
    { ...args, confirm_token: first.confirm_token },
    ctx,
  );
  assert.ok(second.error);
});

test("writes disabled: no preview, no send", async () => {
  const { ctx, calls } = makeCtx({ writes: "false" });
  const r = await runTool(
    tool,
    { to: "9876543210", kind: "text", text: "hi" },
    ctx,
  );
  assert.ok(r.error);
  assert.equal(sends(calls).length, 0);
});

test("document: preview names the PDF, token sends the document input once", async () => {
  const { ctx, calls } = makeCtx();
  const args = {
    to: "9876543210",
    kind: "document",
    document: { type: "welcome", id: 5 },
    text: "Welcome",
  };
  const first = await runTool(tool, args, ctx);
  assert.ok(first.confirm_token, JSON.stringify(first));
  assert.match(JSON.stringify(first), /welcome/);
  assert.equal(sends(calls).length, 0);
  const second = await runTool(
    tool,
    { ...args, confirm_token: first.confirm_token },
    ctx,
  );
  assert.equal(second.error, undefined, JSON.stringify(second));
  assert.deepEqual(sends(calls)[0].slice(1), [
    {
      to: "919876543210",
      kind: "document",
      document: { type: "welcome", id: 5 },
      caption: "Welcome",
    },
    "user-1",
  ]);
});

test("document: closed window, missing document and unknown number are refused", async () => {
  const closed = makeCtx({ windowOpen: false });
  const doc = { type: "invoice", id: 2 };
  assert.match(
    (
      await runTool(
        tool,
        { to: "9876543210", kind: "document", document: doc },
        closed.ctx,
      )
    ).error,
    /24-hour window/i,
  );
  const open = makeCtx();
  assert.match(
    (await runTool(tool, { to: "9876543210", kind: "document" }, open.ctx))
      .error,
    /document/i,
  );
  const unknown = makeCtx({ known: [] });
  assert.match(
    (
      await runTool(
        tool,
        { to: "9876543210", kind: "document", document: doc },
        unknown.ctx,
      )
    ).error,
    /not a known lead or client/i,
  );
  assert.equal(sends(closed.calls).length + sends(open.calls).length, 0);
});

test("document: unknown type or extra keys are rejected by the schema", async () => {
  const parse = (document) =>
    tool.inputSchema.safeParse({ to: "9876543210", kind: "document", document })
      .success;
  assert.equal(parse({ type: "welcome", id: 1 }), true);
  assert.equal(parse({ type: "secret", id: 1 }), false);
  assert.equal(parse({ type: "welcome", id: 1, path: "../x" }), false);
  assert.equal(parse({ type: "welcome", id: 0 }), false);
});
