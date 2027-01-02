import { test } from "node:test";
import assert from "node:assert/strict";
import { runTool, createRateLimiter } from "../src/lib/mcp/runner.js";
import { getTool, tools } from "../src/lib/mcp/tools/index.js";

// Task 13: Confirm-tier tools. First call (no token) returns a preview and issues a token without touching
// the action. Second call with the token and identical args runs the action once. Fakes record every call.

const READ_NAMES = [
  "getLead",
  "getLeadDeleteImpact",
  "getClient",
  "getProject",
  "getReview",
  "getProposal",
  "getInvoice",
  "leadSearchUsage",
  "knownEmails",
];
const WRITE_NAMES = [
  "sendProposal",
  "deleteProposal",
  "sendInvoice",
  "recordInvoicePayment",
  "markInvoiceAsPaid",
  "deleteInvoice",
  "deleteLead",
  "deleteClient",
  "deleteProject",
  "deleteReview",
  "sendCustomEmail",
  "createLeadSearch",
];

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

function makeCtx({ writes = "true", read = {}, write = {}, env = {} } = {}) {
  const calls = [];
  const rec =
    (name, result) =>
    async (...a) => {
      calls.push([name, ...a]);
      return typeof result === "function" ? result(...a) : result;
    };
  const readDeps = {};
  for (const n of READ_NAMES) readDeps[n] = rec(n, n in read ? read[n] : null);
  const writeDeps = {};
  for (const n of WRITE_NAMES)
    writeDeps[n] = rec(n, n in write ? write[n] : { success: true });
  const audits = [];
  const ctx = {
    userId: "user-1",
    clientId: "client-1",
    env: {
      MCP_WRITES_ENABLED: writes === "unset" ? undefined : writes,
      LEAD_SEARCH_API_ENABLED: "true",
      ...env,
    },
    deps: {
      confirmStore: confirmStore(),
      auditStore: {
        async insert(row) {
          audits.push(row);
        },
      },
      now: () => new Date("2026-12-06T10:00:00.000Z"),
      rateLimiter: createRateLimiter({ limit: 1000 }),
      read: readDeps,
      write: writeDeps,
    },
  };
  return { ctx, calls, audits };
}

const writeCalls = (calls) =>
  calls.filter(([n]) => WRITE_NAMES.includes(n)).map((c) => c);
const text = (v) => JSON.stringify(v);

const IRREVERSIBLE = /cannot be undone/i;
const PERMANENT = /permanently removed/i;

// ---- fixtures ----

const PROPOSAL = {
  id: 3,
  title: "Site redesign",
  status: "draft",
  share_token: "SECRET-PROPOSAL-TOKEN",
  lead: { name: "Eve Lead", email: "eve@lead.test" },
};
const INVOICE = {
  id: 4,
  invoice_number: "INV-0004",
  status: "draft",
  total: 1180,
  currency: "INR",
  share_token: "SECRET-INVOICE-TOKEN",
  client: { name: "Acme Ltd", email: "billing@acme.test" },
  bank_account: { account_number: "1234567890123456" },
};
const PARTIAL = { ...INVOICE, status: "partial", received: 680, balance: 500 };
const LEAD = { id: 5, name: "Bob Lead", status: "inquiry" };
const LEAD_IMPACT = { activities: 3, sentEmails: 2, proposals: 1 };
const CLIENT = { id: 6, name: "Carol Client", status: "active" };
const PROJECT = { id: 7, name: "Hotel site", status: "in_progress" };
const REVIEW = { id: 8, name: "Dave Reviewer", status: "approved" };

// One row per tool.
// must: strings the first-call preview must contain. missing: read dep returning "not found".
const SPECS = [
  {
    tool: "proposal_send",
    args: { id: 3 },
    changed: { id: 4 },
    read: { getProposal: PROPOSAL },
    missing: { getProposal: null },
    action: "sendProposal",
    expected: [3],
    must: [
      "3",
      "Site redesign",
      "Eve Lead",
      "eve@lead.test",
      "an email will be sent to eve@lead.test",
      "sent",
    ],
  },
  {
    tool: "proposal_delete",
    args: { id: 3 },
    changed: { id: 4 },
    read: { getProposal: PROPOSAL },
    missing: { getProposal: null },
    action: "deleteProposal",
    expected: [3],
    must: ["3", "Site redesign", "Eve Lead"],
    irreversible: true,
  },
  {
    tool: "invoice_send",
    args: { id: 4 },
    changed: { id: 5 },
    read: { getInvoice: INVOICE },
    missing: { getInvoice: null },
    action: "sendInvoice",
    expected: [4],
    must: [
      "4",
      "INV-0004",
      "Acme Ltd",
      "billing@acme.test",
      "an email will be sent to billing@acme.test",
      "1180",
      "INR",
      "bank details",
      "sent",
    ],
  },
  {
    tool: "invoice_record_payment",
    args: { id: 4, amount: 200, paidAt: "2026-12-05", method: "UPI" },
    changed: { id: 4, amount: 300, paidAt: "2026-12-05", method: "UPI" },
    read: { getInvoice: PARTIAL },
    missing: { getInvoice: null },
    action: "recordInvoicePayment",
    expected: [
      { invoiceId: 4, amount: 200, paidAt: "2026-12-05", method: "UPI" },
    ],
    result: { success: true, status: "partial", balance: 300 },
    must: [
      "INV-0004",
      "Acme Ltd",
      "Record INR 200 received",
      "balance INR 500",
      "INR 300 stays owed and the status becomes partial",
      "Nothing is sent to the client",
    ],
  },
  {
    tool: "invoice_mark_paid",
    args: { id: 4, paidAt: "2026-12-05" },
    changed: { id: 4, paidAt: "2026-12-06" },
    read: { getInvoice: INVOICE },
    missing: { getInvoice: null },
    action: "markInvoiceAsPaid",
    expected: [4, "2026-12-05"],
    result: { success: true, whatsappUrl: "https://wa.me/1?text=x" },
    must: [
      "4",
      "INV-0004",
      "Acme Ltd",
      "1180",
      "INR",
      "status becomes paid AND a payment confirmation email is sent to the client at billing@acme.test",
    ],
  },
  {
    tool: "invoice_delete",
    args: { id: 4 },
    changed: { id: 5 },
    read: { getInvoice: INVOICE },
    missing: { getInvoice: null },
    action: "deleteInvoice",
    expected: [4],
    must: ["4", "INV-0004", "Acme Ltd", "1180", "INR"],
    irreversible: true,
  },
  {
    tool: "lead_delete",
    args: { id: 5 },
    changed: { id: 6 },
    read: { getLead: LEAD, getLeadDeleteImpact: LEAD_IMPACT },
    missing: { getLead: null },
    action: "deleteLead",
    expected: [5],
    must: ["5", "Bob Lead"],
    irreversible: true,
  },
  {
    tool: "client_delete",
    args: { id: 6 },
    changed: { id: 7 },
    read: { getClient: CLIENT },
    missing: { getClient: null },
    action: "deleteClient",
    expected: [6],
    must: ["6", "Carol Client"],
    irreversible: true,
  },
  {
    tool: "project_delete",
    args: { id: 7 },
    changed: { id: 8 },
    read: { getProject: PROJECT },
    missing: { getProject: null },
    action: "deleteProject",
    expected: [7],
    must: ["7", "Hotel site"],
    irreversible: true,
  },
  {
    tool: "review_delete",
    args: { id: 8 },
    changed: { id: 9 },
    read: { getReview: REVIEW },
    missing: { getReview: null },
    action: "deleteReview",
    expected: [8],
    must: ["8", "Dave Reviewer"],
    irreversible: true,
  },
  {
    tool: "email_send",
    args: {
      from: "billing",
      subject: "Hello there",
      body: "<p>Hi</p>",
      to: ["a@x.test", "b@x.test"],
      lead_id: 5,
    },
    changed: {
      from: "billing",
      subject: "Hello there",
      body: "<p>Hi</p>",
      to: ["a@x.test", "evil@x.test"],
      lead_id: 5,
    },
    read: { knownEmails: ["a@x.test", "b@x.test"] },
    action: "sendCustomEmail",
    expected: [
      {
        from: "billing",
        subject: "Hello there",
        body: "<p>Hi</p>",
        to: JSON.stringify(["a@x.test", "b@x.test"]),
        lead_id: 5,
      },
    ],
    must: [
      "Hello there",
      "a@x.test",
      "b@x.test",
      "billing",
      "immediately",
      "<p>Hi</p>",
      "an email will be sent to a@x.test, b@x.test",
    ],
  },
  {
    tool: "lead_search_run",
    args: { city: "Pune", category: "Dental clinic", maxResults: 10 },
    changed: { city: "Pune", category: "Dental clinic", maxResults: 50 },
    read: {
      leadSearchUsage: {
        status: 200,
        body: { used: 100, limit: 230, percent: 43, level: "ok" },
      },
    },
    missing: null,
    action: "createLeadSearch",
    expected: [
      { city: "Pune", category: "Dental clinic", maxResults: 10 },
      {
        MCP_WRITES_ENABLED: "true",
        LEAD_SEARCH_API_ENABLED: "true",
      },
    ],
    result: { status: 201, body: { id: 77, status: "pending" } },
    must: ["Pune", "Dental clinic", "1 search will be used", "130"],
  },
];

const specCtx = (s, opts = {}) =>
  makeCtx({
    read: s.read,
    write: s.result ? { [s.action]: s.result } : {},
    ...opts,
  });

// ---- registry ----

test("every confirm tool is registered with tier confirm, a preview and a valid schema", () => {
  for (const s of SPECS) {
    const tool = getTool(s.tool);
    assert.ok(tool, s.tool);
    assert.equal(tool.tier, "confirm", s.tool);
    assert.equal(typeof tool.preview, "function", s.tool);
    assert.equal(tool.inputSchema.safeParse(s.args).success, true, s.tool);
  }
  const names = tools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  // Contract tools have their own spec in mcp-tools-contracts.test.mjs.
  const CONTRACT_CONFIRM = [
    "contract_send",
    "contract_void",
    "contract_countersign",
    "whatsapp_send", // own spec in mcp-whatsapp-send.test.mjs
  ];
  assert.equal(
    tools.filter((t) => t.tier === "confirm").length,
    SPECS.length + CONTRACT_CONFIRM.length,
  );
});

// ---- the confirm flow, for every tool ----

for (const s of SPECS) {
  test(`${s.tool}: first call previews, issues a token, never calls the action`, async () => {
    const { ctx, calls, audits } = specCtx(s);
    const r = await runTool(getTool(s.tool), s.args, ctx);
    assert.equal(typeof r.confirm_token, "string", text(r));
    assert.ok(r.expires_at);
    const t = text(r.preview);
    for (const m of s.must)
      assert.ok(t.includes(m), `${s.tool} preview missing "${m}": ${t}`);
    if (s.irreversible) {
      assert.match(t, IRREVERSIBLE);
      assert.match(t, PERMANENT);
    }
    assert.deepEqual(writeCalls(calls), [], "action must not run on preview");
    assert.equal(audits.length, 1);
    assert.equal(audits[0].outcome, "confirm_issued");
  });

  test(`${s.tool}: second call with the token and identical args runs the action once`, async () => {
    const { ctx, calls } = specCtx(s);
    const first = await runTool(getTool(s.tool), s.args, ctx);
    const r = await runTool(
      getTool(s.tool),
      { ...s.args, confirm_token: first.confirm_token },
      ctx,
    );
    assert.deepEqual(writeCalls(calls), [[s.action, ...s.expected]]);
    assert.equal(r.ok, true, text(r));
    assert.equal(r.error, undefined);
  });

  test(`${s.tool}: changed args with the token are rejected, action not called`, async () => {
    const { ctx, calls } = specCtx(s);
    const first = await runTool(getTool(s.tool), s.args, ctx);
    const r = await runTool(
      getTool(s.tool),
      { ...s.changed, confirm_token: first.confirm_token },
      ctx,
    );
    assert.equal(r.code, "confirm_failed");
    assert.deepEqual(writeCalls(calls), []);
  });

  test(`${s.tool}: a consumed token cannot be reused`, async () => {
    const { ctx, calls } = specCtx(s);
    const first = await runTool(getTool(s.tool), s.args, ctx);
    const withToken = { ...s.args, confirm_token: first.confirm_token };
    await runTool(getTool(s.tool), withToken, ctx);
    const again = await runTool(getTool(s.tool), withToken, ctx);
    assert.equal(again.code, "confirm_failed");
    assert.equal(again.reason, "used");
    assert.equal(writeCalls(calls).length, 1);
  });

  test(`${s.tool}: writes disabled is rejected before any preview or read`, async () => {
    for (const writes of ["unset", "false", "1"]) {
      const { ctx, calls, audits } = specCtx(s, { writes });
      const r = await runTool(getTool(s.tool), s.args, ctx);
      assert.deepEqual(r, {
        error: "writes disabled",
        code: "writes_disabled",
      });
      assert.deepEqual(calls, []);
      assert.equal(ctx.deps.confirmStore.rows.size, 0);
      assert.equal(audits[0].outcome, "rejected");
    }
  });

  if (s.missing !== undefined) {
    test(`${s.tool}: missing record returns an error and issues no token`, async () => {
      const read = s.missing ?? {
        leadSearchUsage: { status: 500, body: { error: "x" } },
      };
      const { ctx, calls } = makeCtx({ read });
      const r = await runTool(getTool(s.tool), s.args, ctx);
      assert.equal(typeof r.error, "string", text(r));
      assert.equal("confirm_token" in r, false);
      assert.equal(ctx.deps.confirmStore.rows.size, 0);
      assert.deepEqual(writeCalls(calls), []);
    });
  }

  test(`${s.tool}: a failing action returns a fixed error, never the raw message`, async () => {
    const { ctx } = makeCtx({
      read: s.read,
      write: {
        [s.action]:
          s.action === "createLeadSearch"
            ? { status: 500, body: { error: "Could not queue the search." } }
            : { error: "duplicate key violates constraint x" },
      },
    });
    const first = await runTool(getTool(s.tool), s.args, ctx);
    const r = await runTool(
      getTool(s.tool),
      { ...s.args, confirm_token: first.confirm_token },
      ctx,
    );
    assert.equal(typeof r.error, "string");
    assert.equal(/duplicate|constraint/.test(r.error), false);
    assert.equal("ok" in r, false);
  });
}

// ---- preview reads only; no share tokens leak ----

test("previews only call read deps, and never expose a share_token or bank number", async () => {
  for (const s of SPECS) {
    const { ctx, calls } = specCtx(s);
    const r = await runTool(getTool(s.tool), s.args, ctx);
    for (const [n] of calls)
      assert.ok(READ_NAMES.includes(n), `${s.tool}:${n}`);
    const t = text(r);
    assert.equal(t.includes("SECRET-"), false, s.tool);
    assert.equal(t.includes("1234567890123456"), false, s.tool);
  }
});

test("outsider-written names are wrapped as untrusted content", async () => {
  const { ctx } = makeCtx({ read: { getProposal: PROPOSAL } });
  const r = await runTool(getTool("proposal_send"), { id: 3 }, ctx);
  assert.ok(text(r.preview).includes("untrusted_content"));
});

// ---- per-tool extras ----

test("invoice_record_payment: clearing the balance says the client is emailed", async () => {
  const { ctx } = makeCtx({ read: { getInvoice: PARTIAL } });
  const r = await runTool(
    getTool("invoice_record_payment"),
    { id: 4, amount: 500 },
    ctx,
  );
  assert.equal(r.preview.new_status, "paid");
  assert.equal(r.preview.recipient_email, "billing@acme.test");
  assert.match(r.preview.summary, /confirmation email is sent to the client/);
});

test("invoice_record_payment refuses drafts, settled invoices and overpayment", async () => {
  for (const [invoice, amount, error] of [
    [INVOICE, 100, /draft/],
    [{ ...PARTIAL, status: "paid", balance: 0 }, 100, /already fully paid/],
    [{ ...PARTIAL, status: "cancelled" }, 100, /cancelled/],
    [PARTIAL, 500.5, /more than the balance \(INR 500\)/],
  ]) {
    const { ctx, calls } = makeCtx({ read: { getInvoice: invoice } });
    const r = await runTool(
      getTool("invoice_record_payment"),
      { id: 4, amount },
      ctx,
    );
    assert.match(text(r), error);
    assert.equal("confirm_token" in r, false);
    assert.equal(writeCalls(calls).length, 0);
  }
});

test("a partly paid invoice: mark paid states the rest, sending again keeps the status", async () => {
  const { ctx } = makeCtx({ read: { getInvoice: PARTIAL } });
  const paid = await runTool(getTool("invoice_mark_paid"), { id: 4 }, ctx);
  assert.match(paid.preview.summary, /INR 500 still owed is recorded/);
  const sent = await runTool(getTool("invoice_send"), { id: 4 }, ctx);
  assert.equal(sent.preview.new_status, "partial");
});

test("invoice_mark_paid without paidAt passes undefined; whatsappUrl is not returned", async () => {
  const { ctx, calls } = makeCtx({
    read: { getInvoice: INVOICE },
    write: {
      markInvoiceAsPaid: { success: true, whatsappUrl: "https://wa.me/1?x=1" },
    },
  });
  const first = await runTool(getTool("invoice_mark_paid"), { id: 4 }, ctx);
  const r = await runTool(
    getTool("invoice_mark_paid"),
    { id: 4, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(writeCalls(calls), [["markInvoiceAsPaid", 4, undefined]]);
  assert.equal(r.ok, true);
  assert.equal(text(r).includes("wa.me"), false);
});

test("invoice_mark_paid refuses an already paid invoice at preview", async () => {
  const { ctx } = makeCtx({
    read: { getInvoice: { ...INVOICE, status: "paid" } },
  });
  const r = await runTool(getTool("invoice_mark_paid"), { id: 4 }, ctx);
  assert.equal(typeof r.error, "string");
  assert.equal("confirm_token" in r, false);
});

test("proposal_send and invoice_send refuse a record whose recipient has no email", async () => {
  for (const [tool, read, id] of [
    ["proposal_send", { getProposal: { ...PROPOSAL, lead: { name: "E" } } }, 3],
    ["invoice_send", { getInvoice: { ...INVOICE, client: { name: "A" } } }, 4],
    [
      "invoice_mark_paid",
      { getInvoice: { ...INVOICE, client: { name: "A" } } },
      4,
    ],
  ]) {
    const { ctx } = makeCtx({ read });
    const r = await runTool(getTool(tool), { id }, ctx);
    assert.equal(typeof r.error, "string", tool);
    assert.equal("confirm_token" in r, false, tool);
  }
});

test("invoice_mark_paid schema: paidAt must be YYYY-MM-DD", () => {
  const s = getTool("invoice_mark_paid").inputSchema;
  assert.equal(s.safeParse({ id: 1, paidAt: "2026-12-05" }).success, true);
  assert.equal(s.safeParse({ id: 1, paidAt: "5 Dec" }).success, false);
  assert.equal(
    s.safeParse({ id: 1, paidAt: "2026-12-05T10:00" }).success,
    false,
  );
});

test("id schemas reject non-positive or non-integer ids", () => {
  for (const name of [
    "proposal_send",
    "proposal_delete",
    "invoice_send",
    "invoice_mark_paid",
    "invoice_delete",
    "lead_delete",
    "client_delete",
    "project_delete",
    "review_delete",
  ]) {
    const s = getTool(name).inputSchema;
    for (const bad of [0, -1, 1.5, "3", undefined])
      assert.equal(s.safeParse({ id: bad }).success, false, `${name} ${bad}`);
  }
});

test("email_send schema: recipients, sender and lengths are validated", () => {
  const s = getTool("email_send").inputSchema;
  const ok = { subject: "s", body: "b", to: ["a@x.test"] };
  assert.equal(s.safeParse(ok).success, true);
  assert.equal(s.safeParse({ ...ok, to: [] }).success, false);
  assert.equal(s.safeParse({ ...ok, to: ["nope"] }).success, false);
  assert.equal(
    s.safeParse({
      ...ok,
      to: Array.from({ length: 51 }, (_, i) => `a${i}@x.test`),
    }).success,
    false,
  );
  assert.equal(s.safeParse({ ...ok, from: "root" }).success, false);
  assert.equal(s.safeParse({ ...ok, subject: "" }).success, false);
  assert.equal(s.safeParse({ ...ok, body: "" }).success, false);
  assert.equal(s.safeParse({ ...ok, files: "[]" }).success, false);
});

test("email_send defaults the sender to contact and omits unset ids", async () => {
  const { ctx, calls } = makeCtx({ read: { knownEmails: ["a@x.test"] } });
  const args = { subject: "Hi", body: "<p>x</p>", to: ["a@x.test"] };
  const first = await runTool(getTool("email_send"), args, ctx);
  assert.ok(text(first.preview).includes("contact"));
  await runTool(
    getTool("email_send"),
    { ...args, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(writeCalls(calls), [
    [
      "sendCustomEmail",
      {
        from: "contact",
        subject: "Hi",
        body: "<p>x</p>",
        to: JSON.stringify(["a@x.test"]),
      },
    ],
  ]);
});

// ---- lead_search_run ----

const USAGE_OK = {
  status: 200,
  body: { used: 100, limit: 230, percent: 43, level: "ok" },
};
const SEARCH = { city: "Pune", category: "Dental clinic" };

test("lead_search_run preview: worst case 1 search, remaining budget, defaults shown", async () => {
  const { ctx, calls } = makeCtx({ read: { leadSearchUsage: USAGE_OK } });
  const r = await runTool(getTool("lead_search_run"), SEARCH, ctx);
  const t = text(r.preview);
  assert.ok(t.includes("1 search will be used"));
  assert.ok(t.includes("130"), "remaining = 230 - 100");
  assert.ok(t.includes("20"), "default max results");
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["leadSearchUsage"],
  );
  assert.equal(r.preview.worst_case_searches, 1);
  assert.equal(r.preview.budget.remaining, 130);
});

test("lead_search_run: kill switch off -> error, no token, no job", async () => {
  for (const flag of [undefined, "false", "TRUE", "1"]) {
    const { ctx, calls } = makeCtx({
      read: { leadSearchUsage: USAGE_OK },
      env: { LEAD_SEARCH_API_ENABLED: flag },
    });
    const r = await runTool(getTool("lead_search_run"), SEARCH, ctx);
    assert.equal(typeof r.error, "string", String(flag));
    assert.equal("confirm_token" in r, false);
    assert.deepEqual(writeCalls(calls), []);
    assert.equal(ctx.deps.confirmStore.rows.size, 0);
  }
});

test("lead_search_run: kill switch turned off between preview and confirm -> no job", async () => {
  const { ctx, calls } = makeCtx({ read: { leadSearchUsage: USAGE_OK } });
  const first = await runTool(getTool("lead_search_run"), SEARCH, ctx);
  ctx.env.LEAD_SEARCH_API_ENABLED = "false";
  const r = await runTool(
    getTool("lead_search_run"),
    { ...SEARCH, confirm_token: first.confirm_token },
    ctx,
  );
  assert.equal(typeof r.error, "string");
  assert.deepEqual(writeCalls(calls), []);
});

test("lead_search_run: budget blocked or unreadable -> error, no token, no job", async () => {
  for (const usage of [
    {
      status: 200,
      body: { used: 230, limit: 230, percent: 100, level: "blocked" },
    },
    { status: 500, body: { error: "Could not load usage." } },
  ]) {
    const { ctx, calls } = makeCtx({ read: { leadSearchUsage: usage } });
    const r = await runTool(getTool("lead_search_run"), SEARCH, ctx);
    assert.equal(typeof r.error, "string");
    assert.equal("confirm_token" in r, false);
    assert.deepEqual(writeCalls(calls), []);
    assert.equal(ctx.deps.confirmStore.rows.size, 0);
  }
});

test("lead_search_run: budget blocked at confirm time (429 from createJob) -> error, no id", async () => {
  const { ctx } = makeCtx({
    read: { leadSearchUsage: USAGE_OK },
    write: {
      createLeadSearch: {
        status: 429,
        body: {
          error: "This month's search limit is reached. Try next month.",
        },
      },
    },
  });
  const first = await runTool(getTool("lead_search_run"), SEARCH, ctx);
  const r = await runTool(
    getTool("lead_search_run"),
    { ...SEARCH, confirm_token: first.confirm_token },
    ctx,
  );
  assert.match(r.error, /limit is reached/);
  assert.equal("id" in r, false);
});

test("lead_search_run: success returns the job id and status", async () => {
  const { ctx } = makeCtx({
    read: { leadSearchUsage: USAGE_OK },
    write: {
      createLeadSearch: { status: 201, body: { id: 9, status: "pending" } },
    },
  });
  const first = await runTool(getTool("lead_search_run"), SEARCH, ctx);
  const r = await runTool(
    getTool("lead_search_run"),
    { ...SEARCH, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(r, { ok: true, id: 9, status: "pending" });
});

test("lead_search_run schema: city and category 2-80 chars, maxResults 1-50, forceRefresh boolean", () => {
  const s = getTool("lead_search_run").inputSchema;
  assert.equal(s.safeParse(SEARCH).success, true);
  assert.equal(s.safeParse({ ...SEARCH, maxResults: 50 }).success, true);
  assert.equal(s.safeParse({ ...SEARCH, forceRefresh: true }).success, true);
  for (const bad of [
    {},
    { city: "P", category: "x".repeat(2) },
    { city: "Pune", category: "x" },
    { ...SEARCH, city: "x".repeat(81) },
    { ...SEARCH, maxResults: 0 },
    { ...SEARCH, maxResults: 51 },
    { ...SEARCH, maxResults: 1.5 },
    { ...SEARCH, forceRefresh: "yes" },
  ])
    assert.equal(s.safeParse(bad).success, false, text(bad));
});

test("lead_search_run does not use requestLeadSearch", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile(
    new URL("../src/lib/mcp/tools/lead-search.js", import.meta.url),
    "utf8",
  );
  assert.equal(src.includes("requestLeadSearch"), false);
});

// ---- email_send recipient allowlist and full preview ----

const EMAIL = {
  subject: "Quarterly update",
  body: "<p>Hi</p>",
  to: ["a@x.test"],
};

test("email_send: unknown recipient -> rejected, no preview, no token, handler not called", async () => {
  const { ctx, calls } = makeCtx({ read: { knownEmails: [] } });
  const r = await runTool(getTool("email_send"), EMAIL, ctx);
  assert.equal(typeof r.error, "string");
  assert.equal("preview" in r, false);
  assert.equal("confirm_token" in r, false);
  assert.equal(ctx.deps.confirmStore.rows.size, 0);
  assert.deepEqual(writeCalls(calls), []);
});

test("email_send: mix of known and unknown addresses is rejected as a whole", async () => {
  const { ctx, calls } = makeCtx({ read: { knownEmails: ["a@x.test"] } });
  const r = await runTool(
    getTool("email_send"),
    { ...EMAIL, to: ["a@x.test", "stranger@evil.test"] },
    ctx,
  );
  assert.equal(typeof r.error, "string");
  assert.ok(r.error.includes("stranger@evil.test"));
  assert.equal("confirm_token" in r, false);
  assert.deepEqual(writeCalls(calls), []);
});

test("email_send: allowlist match is case-insensitive; lookup failure rejects", async () => {
  const ok = makeCtx({ read: { knownEmails: ["a@x.test"] } });
  const r = await runTool(
    getTool("email_send"),
    { ...EMAIL, to: ["A@X.test"] },
    ok.ctx,
  );
  assert.equal(typeof r.confirm_token, "string");
  for (const knownEmails of [null, { error: "db" }]) {
    const bad = makeCtx({ read: { knownEmails } });
    const b = await runTool(getTool("email_send"), EMAIL, bad.ctx);
    assert.equal(typeof b.error, "string");
    assert.equal("confirm_token" in b, false);
  }
});

test("email_send: preview shows full address, subject and a 3000-char body untruncated", async () => {
  const body = "<p>" + "0123456789".repeat(300) + "</p>";
  const subject = "S".repeat(190);
  const { ctx } = makeCtx({ read: { knownEmails: ["long.address@x.test"] } });
  const r = await runTool(
    getTool("email_send"),
    { subject, body, to: ["long.address@x.test"] },
    ctx,
  );
  const t = text(r.preview);
  assert.ok(t.includes("long.address@x.test"));
  assert.ok(t.includes(subject));
  assert.ok(t.includes(body));
});

test("email_send: known address, confirm with same args -> handler called once", async () => {
  const { ctx, calls } = makeCtx({ read: { knownEmails: ["a@x.test"] } });
  const first = await runTool(getTool("email_send"), EMAIL, ctx);
  await runTool(
    getTool("email_send"),
    { ...EMAIL, confirm_token: first.confirm_token },
    ctx,
  );
  assert.equal(writeCalls(calls).length, 1);
});

test("lead_delete preview shows the lead and what the delete removes or unlinks", async () => {
  const { ctx, calls } = makeCtx({
    read: { getLead: LEAD, getLeadDeleteImpact: LEAD_IMPACT },
  });
  const r = await runTool(getTool("lead_delete"), { id: 5 }, ctx);
  const p = r.preview;
  assert.equal(p.record.id, 5);
  assert.ok(text(p).includes("Bob Lead"));
  assert.deepEqual(p.record.links, {
    activities_deleted: 3,
    sent_emails_unlinked: 2,
    proposals_unlinked: 1,
  });
  assert.match(p.summary, /3 activities/);
  assert.match(p.summary, /2 sent emails/);
  assert.match(p.summary, /1 proposal \(they are kept/);
  assert.match(p.summary, IRREVERSIBLE);
  assert.deepEqual(
    calls.find(([n]) => n === "getLeadDeleteImpact"),
    ["getLeadDeleteImpact", 5],
  );
});

test("lead_delete preview errors when the impact cannot be read, issuing no token", async () => {
  const { ctx } = makeCtx({
    read: { getLead: LEAD, getLeadDeleteImpact: { error: "x" } },
  });
  const r = await runTool(getTool("lead_delete"), { id: 5 }, ctx);
  assert.equal(typeof r.error, "string");
  assert.equal("confirm_token" in r, false);
});

test("lead_delete handler calls deleteLead once with the id", async () => {
  const { ctx, calls } = makeCtx({
    read: { getLead: LEAD, getLeadDeleteImpact: LEAD_IMPACT },
  });
  const first = await runTool(getTool("lead_delete"), { id: 5 }, ctx);
  const r = await runTool(
    getTool("lead_delete"),
    { id: 5, confirm_token: first.confirm_token },
    ctx,
  );
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(writeCalls(calls), [["deleteLead", 5]]);
});
