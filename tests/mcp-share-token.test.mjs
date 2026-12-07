// share_token is a bearer capability for the public share pages (it returns full bank details).
// It must never appear in any MCP tool output or in the audit log.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runTool, createRateLimiter } from "../src/lib/mcp/runner.js";
import { tools } from "../src/lib/mcp/tools/index.js";
import { redactArgs } from "../src/lib/mcp/audit.js";
import { invoiceView, proposalView } from "../src/lib/mcp/shape.js";
import { stripShareTokens } from "../src/lib/mcp/scrub.js";

const TOKEN = "3f2c9e1a-7b4d-4c8e-9a1f-0d5e6b7c8d9e";
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const ROW = {
  id: 1,
  title: "Proposal",
  invoice_number: "INV-1",
  status: "sent",
  total: 10,
  currency: "USD",
  notes: "note",
  content: "body",
  pricing: {},
  share_token: TOKEN,
  client: {
    name: "Acme",
    email: "a@example.com",
    company: "Acme Co",
    phone: "1",
  },
  lead: {
    name: "Lead",
    email: "l@example.com",
    phone: "2",
    share_token: TOKEN,
  },
  bank_account: {
    id: 2,
    label: "Main",
    account_holder: "Holder",
    account_number: "000011112222",
    iban: "GB00TEST0000111122",
  },
};

const LIST_FNS = new Set([
  "listLeads",
  "listProspects",
  "listProposals",
  "listInvoices",
  "listReviews",
  "listSentEmails",
  "listBankAccounts",
]);

function respFor(name) {
  if (name === "dashboardStats")
    return {
      totalLeads: 1,
      recentInvoices: [ROW],
      overdueInvoices: [ROW],
      recentLeads: [ROW],
      recentClients: [ROW],
    };
  if (name === "listProspects") return [ROW];
  if (name.startsWith("leadSearch")) return { status: 200, body: ROW };
  if (name === "listBookings") return { bookings: [ROW] };
  if (name === "listLinearIssues") return { issues: [ROW] };
  if (name === "listTeam") return { users: [ROW] };
  if (LIST_FNS.has(name)) return { data: [ROW], total: 1 };
  return ROW;
}

function makeCtx() {
  // Every read dep returns the fixture shape for its name.
  const readDeps = new Proxy(
    {},
    { get: (_t, name) => async () => structuredClone(respFor(String(name))) },
  );
  return {
    userId: "user-1",
    clientId: "client-1",
    env: { MCP_WRITES_ENABLED: undefined },
    deps: {
      confirmStore: {},
      auditStore: {
        async insert() {},
        async listRecent() {
          return [];
        },
      },
      now: () => new Date("2026-12-06T10:00:00.000Z"),
      rateLimiter: createRateLimiter(),
      read: readDeps,
    },
  };
}

test("stripShareTokens removes share_token keys at any depth and keeps other fields", () => {
  const out = stripShareTokens({
    a: 1,
    share_token: TOKEN,
    nested: [{ share_token: TOKEN, b: 2 }],
  });
  assert.deepEqual(out, { a: 1, nested: [{ b: 2 }] });
  assert.equal(stripShareTokens(null), null);
});

test("invoiceView and proposalView drop share_token, including inside joined rows", () => {
  assert.equal(JSON.stringify(invoiceView(ROW)).includes(TOKEN), false);
  assert.equal(JSON.stringify(proposalView(ROW)).includes(TOKEN), false);
});

test("audit args never carry a share token", () => {
  const text = JSON.stringify(
    redactArgs({ share_token: TOKEN, nested: { share_token: TOKEN }, id: 3 }),
  );
  assert.equal(text.includes(TOKEN), false);
  assert.equal(UUID.test(text), false);
});

test("every read tool output is free of share_token keys and UUID-shaped tokens", async () => {
  const readTools = tools.filter((t) => t.tier === "read");
  assert.ok(readTools.length >= 12, "all read tools are covered");
  for (const tool of readTools) {
    const args = tool.inputSchema.safeParse({}).success ? {} : { id: 1 };
    const ctx = makeCtx();
    const result = await runTool(tool, args, ctx);
    assert.notEqual(
      result.error,
      "Tool failed",
      `${tool.name} must run on the fixture`,
    );
    const text = JSON.stringify(result);
    assert.equal(
      text.includes('"share_token"'),
      false,
      `${tool.name} output has share_token key`,
    );
    assert.equal(
      UUID.test(text),
      false,
      `${tool.name} output has a UUID-shaped token`,
    );
  }
});
