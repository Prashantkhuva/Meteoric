import { test } from "node:test";
import assert from "node:assert/strict";
import { runTool, createRateLimiter } from "../src/lib/mcp/runner.js";
import { getTool } from "../src/lib/mcp/tools/index.js";

// Task 12: Change-tier tools. Each wraps one injected ctx.deps.write function; the fakes record calls.

const WRITE_NAMES = [
  "addLead",
  "updateLead",
  "updateLeadStatus",
  "logLeadActivity",
  "addClient",
  "updateClient",
  "updateClientStatus",
  "createProject",
  "updateProjectStatus",
  "createProposal",
  "updateProposal",
  "createInvoice",
  "updateInvoice",
  "updateReviewStatus",
  "createLinearIssue",
  "updateLinearIssue",
];

function changeCtx({ writes = "true", write = {}, read = {} } = {}) {
  const calls = [];
  const rec =
    (name, result) =>
    async (...a) => {
      calls.push([name, ...a]);
      return typeof result === "function" ? result(...a) : result;
    };
  const writeDeps = {};
  for (const n of WRITE_NAMES)
    writeDeps[n] = rec(n, n in write ? write[n] : { success: true });
  const readDeps = {};
  for (const n of ["getLead", "getClient", "getProposal", "getInvoice"])
    readDeps[n] = rec(n, n in read ? read[n] : null);
  const audits = [];
  const ctx = {
    userId: "user-1",
    clientId: "client-1",
    env: { MCP_WRITES_ENABLED: writes === "unset" ? undefined : writes },
    deps: {
      confirmStore: {},
      auditStore: {
        async insert(row) {
          audits.push(row);
        },
      },
      now: () => new Date("2026-12-06T10:00:00.000Z"),
      rateLimiter: createRateLimiter(),
      write: writeDeps,
      read: readDeps,
    },
  };
  return { ctx, calls, audits };
}

const run = (name, args, opts) => {
  const c = changeCtx(opts);
  return runTool(getTool(name), args, c.ctx).then((result) => ({
    result,
    ...c,
  }));
};

// ---- registry + writes gate ----

const CASES = [
  ["lead_create", { name: "Eve" }],
  ["lead_update", { id: 1, company: "X" }],
  ["lead_change_stage", { id: 1, status: "proposal" }],
  ["lead_add_note", { id: 1, note: "called" }],
  ["client_create", { name: "Acme" }],
  ["client_update", { id: 1, name: "Acme 2" }],
  ["project_create", { name: "Site" }],
  ["project_update_status", { id: 1, status: "review" }],
  ["proposal_create_draft", { title: "P" }],
  ["proposal_update_draft", { id: 1, title: "P2" }],
  [
    "invoice_create_draft",
    { items: [{ description: "d", quantity: 1, rate: 5 }] },
  ],
  ["invoice_update_draft", { id: 1, tax: 2 }],
  ["review_set_status", { id: 1, status: "approved" }],
  ["linear_create_issue", { title: "t", description: "d" }],
  ["linear_update_status", { issueId: "i1", stateId: "s1" }],
];

test("every change tool is registered with tier change", () => {
  for (const [name] of CASES) {
    const tool = getTool(name);
    assert.ok(tool, name);
    assert.equal(tool.tier, "change", name);
    assert.equal(
      tool.inputSchema.safeParse(CASES.find((c) => c[0] === name)[1]).success,
      true,
      name,
    );
  }
});

test("writes disabled: blocked, no admin function and no read is called", async () => {
  for (const [name, args] of CASES) {
    for (const writes of ["unset", "false", "1"]) {
      const { result, calls, audits } = await run(name, args, { writes });
      assert.deepEqual(
        result,
        { error: "writes disabled", code: "writes_disabled" },
        `${name} ${writes}`,
      );
      assert.deepEqual(calls, [], `${name} ${writes}`);
      assert.equal(audits.length, 1);
      assert.equal(audits[0].outcome, "rejected");
    }
  }
});

// ---- leads ----

test("lead_create calls addLead once with the input and returns the id", async () => {
  const input = {
    name: "Eve",
    email: "e@x.test",
    phone: "+91 98765 43210",
    company: "Acme",
    services: "web",
    budget: "5k",
    currency: "INR",
    details: "hello",
    notes: "n",
    follow_up_at: "2026-12-10",
    follow_up_time: "10:30",
    follow_up_note: "ring",
    follow_up_status: "pending",
    timeline: "1 month",
    source: "manual",
  };
  const { result, calls } = await run("lead_create", input, {
    write: { addLead: { success: true, id: 42 } },
  });
  assert.deepEqual(calls, [["addLead", input]]);
  assert.deepEqual(result, { ok: true, id: 42 });
});

test("lead_create schema: name required, bad types rejected, no status field", () => {
  const s = getTool("lead_create").inputSchema;
  assert.equal(s.safeParse({}).success, false);
  assert.equal(s.safeParse({ name: "" }).success, false);
  assert.equal(s.safeParse({ name: "a", email: "nope" }).success, false);
  assert.equal(
    s.safeParse({ name: "a", follow_up_at: "12/10" }).success,
    false,
  );
  assert.equal(
    s.safeParse({ name: "a", follow_up_status: "x" }).success,
    false,
  );
  assert.equal("status" in s.shape, false);
});

test("create actions that fail return a fixed error, never the raw message", async () => {
  for (const [tool, fn, args] of [
    ["lead_create", "addLead", { name: "a" }],
    ["client_create", "addClient", { name: "a" }],
    ["project_create", "createProject", { name: "a" }],
    ["proposal_create_draft", "createProposal", { title: "a" }],
    ["invoice_create_draft", "createInvoice", { items: [] }],
  ]) {
    const { result } = await run(tool, args, {
      write: { [fn]: { error: "duplicate key value violates constraint x" } },
    });
    assert.equal(typeof result.error, "string", tool);
    assert.equal(/duplicate|constraint/.test(result.error), false, tool);
    assert.equal("ok" in result, false, tool);
  }
});

test("a thrown admin function becomes the runner's fixed tool_failed", async () => {
  const { result } = await run(
    "lead_create",
    { name: "a" },
    {
      write: {
        addLead: () => {
          throw new Error("db host secret");
        },
      },
    },
  );
  assert.deepEqual(result, { error: "Tool failed", code: "tool_failed" });
});

const CURRENT_LEAD = {
  id: 5,
  name: "Eve",
  email: "e@x.test",
  phone: "+91 98765 43210",
  company: "Acme",
  services: "web",
  budget: "5k",
  currency: "INR",
  details: "hello",
  notes: "keep me",
  follow_up_at: "2026-12-10",
  follow_up_time: "10:30",
  follow_up_note: null,
  follow_up_status: "pending",
  timeline: null,
  source: "website",
  status: "discovery",
  ai_score: 80,
  created_at: "2026-12-01",
};

test("lead_update reads the lead, merges supplied fields over it, calls updateLead once", async () => {
  const { result, calls } = await run(
    "lead_update",
    { id: 5, company: "New Co", notes: "" },
    { read: { getLead: CURRENT_LEAD } },
  );
  assert.deepEqual(calls, [
    ["getLead", 5],
    [
      "updateLead",
      {
        id: 5,
        name: "Eve",
        email: "e@x.test",
        phone: "+91 98765 43210",
        company: "New Co",
        services: "web",
        budget: "5k",
        currency: "INR",
        details: "hello",
        notes: "",
        follow_up_at: "2026-12-10",
        follow_up_time: "10:30",
        follow_up_status: "pending",
        source: "website",
      },
    ],
  ]);
  assert.deepEqual(result, { ok: true });
});

test("lead_update omitted fields keep current values; status and score are never sent", async () => {
  const { calls } = await run(
    "lead_update",
    { id: 5, name: "Eve 2" },
    { read: { getLead: CURRENT_LEAD } },
  );
  const sent = calls.find((c) => c[0] === "updateLead")[1];
  assert.equal(sent.name, "Eve 2");
  assert.equal(sent.notes, "keep me");
  assert.equal(sent.company, "Acme");
  assert.equal("status" in sent, false);
  assert.equal("ai_score" in sent, false);
});

test("lead_update: missing lead errors and updateLead is not called", async () => {
  for (const getLead of [null, { error: "Forbidden" }]) {
    const { result, calls } = await run(
      "lead_update",
      { id: 5, name: "x" },
      { read: { getLead } },
    );
    assert.equal(typeof result.error, "string");
    assert.deepEqual(
      calls.map((c) => c[0]),
      ["getLead"],
    );
  }
});

test("lead_change_stage calls updateLeadStatus(id, status)", async () => {
  const { result, calls } = await run("lead_change_stage", {
    id: 7,
    status: "lost",
  });
  assert.deepEqual(calls, [["updateLeadStatus", 7, "lost"]]);
  assert.deepEqual(result, { ok: true });
  const s = getTool("lead_change_stage").inputSchema;
  assert.equal(s.safeParse({ id: 1, status: "won" }).success, false);
  for (const st of [
    "inquiry",
    "discovery",
    "proposal",
    "in_progress",
    "completed",
    "lost",
  ])
    assert.equal(s.safeParse({ id: 1, status: st }).success, true, st);
});

test("lead_add_note logs an 'other' activity and never touches updateLead", async () => {
  const { result, calls } = await run("lead_add_note", {
    id: 9,
    note: "Spoke on the phone",
  });
  assert.deepEqual(calls, [
    [
      "logLeadActivity",
      { lead_id: 9, outcome: "other", note: "Spoke on the phone" },
    ],
  ]);
  assert.deepEqual(result, { ok: true });
  const s = getTool("lead_add_note").inputSchema;
  assert.equal(s.safeParse({ id: 1, note: "x".repeat(500) }).success, true);
  assert.equal(s.safeParse({ id: 1, note: "x".repeat(501) }).success, false);
  assert.equal(s.safeParse({ id: 1, note: "   " }).success, false);
});

// ---- clients ----

test("client_create calls addClient once and returns the id", async () => {
  const input = {
    name: "Acme",
    email: "a@acme.test",
    phone: "123456",
    company: "Acme Ltd",
  };
  const { result, calls } = await run("client_create", input, {
    write: { addClient: { success: true, id: 11 } },
  });
  assert.deepEqual(calls, [["addClient", input]]);
  assert.deepEqual(result, { ok: true, id: 11 });
});

const CURRENT_CLIENT = {
  id: 3,
  name: "Acme",
  email: "a@acme.test",
  phone: "123456",
  company: "Acme Ltd",
  status: "active",
  created_at: "2026-01-01",
};

test("client_update merges over the current record; status goes through updateClientStatus", async () => {
  const { result, calls } = await run(
    "client_update",
    { id: 3, phone: "999999", status: "at_risk" },
    { read: { getClient: CURRENT_CLIENT } },
  );
  assert.deepEqual(calls, [
    ["getClient", 3],
    [
      "updateClient",
      {
        id: 3,
        name: "Acme",
        email: "a@acme.test",
        phone: "999999",
        company: "Acme Ltd",
      },
    ],
    ["updateClientStatus", 3, "at_risk"],
  ]);
  assert.deepEqual(result, { ok: true });
});

test("client_update with only status skips updateClient and the read", async () => {
  const { calls } = await run("client_update", { id: 3, status: "churned" });
  assert.deepEqual(calls, [["updateClientStatus", 3, "churned"]]);
});

test("client_update with only fields never calls updateClientStatus", async () => {
  const { calls } = await run(
    "client_update",
    { id: 3, name: "New" },
    { read: { getClient: CURRENT_CLIENT } },
  );
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["getClient", "updateClient"],
  );
});

test("client_update: failed field update stops before the status change", async () => {
  const { result, calls } = await run(
    "client_update",
    { id: 3, name: "New", status: "active" },
    {
      read: { getClient: CURRENT_CLIENT },
      write: { updateClient: { error: "x" } },
    },
  );
  assert.equal(typeof result.error, "string");
  assert.equal(
    calls.some((c) => c[0] === "updateClientStatus"),
    false,
  );
});

test("client_update: missing client errors without writing; needs at least one change", async () => {
  const { result, calls } = await run(
    "client_update",
    { id: 3, name: "x" },
    { read: { getClient: null } },
  );
  assert.equal(typeof result.error, "string");
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["getClient"],
  );
  const s = getTool("client_update").inputSchema;
  assert.equal(s.safeParse({ id: 3 }).success, false);
  assert.equal(s.safeParse({ id: 3, status: "nope" }).success, false);
});

// ---- projects ----

test("project_create calls createProject once and returns the id", async () => {
  const input = {
    client_id: 3,
    name: "Site",
    description: "d",
    status: "planning",
    start_date: "2026-12-01",
    deadline: "2027-01-01",
    budget: 1000,
    currency: "INR",
    services: "web",
    notes: "n",
  };
  const { result, calls } = await run("project_create", input, {
    write: { createProject: { success: true, id: 8 } },
  });
  assert.deepEqual(calls, [["createProject", input]]);
  assert.deepEqual(result, { ok: true, id: 8 });
});

test("project_update_status calls updateProjectStatus(id, status)", async () => {
  const { result, calls } = await run("project_update_status", {
    id: 8,
    status: "on_hold",
  });
  assert.deepEqual(calls, [["updateProjectStatus", 8, "on_hold"]]);
  assert.deepEqual(result, { ok: true });
  assert.equal(
    getTool("project_update_status").inputSchema.safeParse({
      id: 1,
      status: "done",
    }).success,
    false,
  );
});

// ---- proposals ----

test("proposal_create_draft calls createProposal once, returns the id, accepts no status", async () => {
  const input = {
    lead_id: 5,
    title: "Website",
    content: { type: "doc", content: [] },
    pricing: [{ description: "Design", rate: 100 }],
    currency: "INR",
    timeline: "4 weeks",
    terms: "50% upfront",
  };
  const { result, calls } = await run("proposal_create_draft", input, {
    write: { createProposal: { success: true, id: 21 } },
  });
  assert.deepEqual(calls, [["createProposal", input]]);
  assert.deepEqual(result, { ok: true, id: 21 });
  assert.equal(
    "status" in getTool("proposal_create_draft").inputSchema.shape,
    false,
  );
});

const CURRENT_PROPOSAL = {
  id: 4,
  lead_id: 5,
  title: "Website",
  status: "draft",
  content: { type: "doc" },
  pricing: [{ description: "Design", rate: 100 }],
  currency: "INR",
  timeline: "4 weeks",
  terms: null,
  share_token: "tok",
  lead: { name: "Eve" },
};

test("proposal_update_draft schema rejects status and unknown keys", () => {
  const s = getTool("proposal_update_draft").inputSchema;
  assert.equal(s.safeParse({ id: 4, title: "x" }).success, true);
  assert.equal(s.safeParse({ id: 4, status: "sent" }).success, false);
  assert.equal(s.safeParse({ id: 4, status: "draft" }).success, false);
  assert.equal("status" in s.shape, false);
});

test("proposal_update_draft merges over a draft and calls updateProposal once without status", async () => {
  const { result, calls } = await run(
    "proposal_update_draft",
    { id: 4, title: "Website v2" },
    { read: { getProposal: CURRENT_PROPOSAL } },
  );
  assert.deepEqual(calls, [
    ["getProposal", 4],
    [
      "updateProposal",
      {
        id: 4,
        lead_id: 5,
        title: "Website v2",
        content: { type: "doc" },
        pricing: [{ description: "Design", rate: 100 }],
        currency: "INR",
        timeline: "4 weeks",
      },
    ],
  ]);
  assert.deepEqual(result, { ok: true });
});

test("proposal_update_draft never forwards status even when handed one directly", async () => {
  const { calls } = await run(
    "proposal_update_draft",
    { id: 4, title: "x", status: "accepted" },
    { read: { getProposal: CURRENT_PROPOSAL } },
  );
  const sent = calls.find((c) => c[0] === "updateProposal")[1];
  assert.equal("status" in sent, false);
  assert.equal("share_token" in sent, false);
});

test("proposal_update_draft refuses non-draft proposals without calling updateProposal", async () => {
  for (const status of ["sent", "viewed", "accepted", "rejected", undefined]) {
    const { result, calls } = await run(
      "proposal_update_draft",
      { id: 4, title: "x" },
      { read: { getProposal: { ...CURRENT_PROPOSAL, status } } },
    );
    assert.equal(typeof result.error, "string", String(status));
    assert.deepEqual(
      calls.map((c) => c[0]),
      ["getProposal"],
      String(status),
    );
  }
  const { result, calls } = await run(
    "proposal_update_draft",
    { id: 4, title: "x" },
    { read: { getProposal: null } },
  );
  assert.equal(typeof result.error, "string");
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["getProposal"],
  );
});

// ---- invoices ----

test("invoice_create_draft calls createInvoice once, returns the id, accepts no status", async () => {
  const input = {
    client_id: 3,
    proposal_id: 4,
    bank_account_id: 2,
    items: [{ description: "Design", quantity: 2, rate: 500 }],
    tax: 10,
    currency: "INR",
    notes: "n",
    terms: "t",
    due_date: "2026-12-31",
  };
  const { result, calls } = await run("invoice_create_draft", input, {
    write: { createInvoice: { success: true, id: 30 } },
  });
  assert.deepEqual(calls, [["createInvoice", input]]);
  assert.deepEqual(result, { ok: true, id: 30 });
  const s = getTool("invoice_create_draft").inputSchema;
  assert.equal("status" in s.shape, false);
  assert.equal(
    s.safeParse({ items: [{ description: "d", quantity: -1, rate: 1 }] })
      .success,
    false,
  );
});

const CURRENT_INVOICE = {
  id: 6,
  client_id: 3,
  proposal_id: null,
  bank_account_id: 2,
  invoice_number: "INV-0001",
  status: "draft",
  items: [{ description: "Design", quantity: 2, rate: 500 }],
  subtotal: 1000,
  tax: 10,
  total: 1010,
  currency: "INR",
  notes: "old",
  terms: null,
  due_date: "2026-12-31",
  share_token: "tok",
  client: { name: "Acme" },
  bank_account: { account_number: "123456789012" },
};

test("invoice_update_draft schema rejects status and unknown keys", () => {
  const s = getTool("invoice_update_draft").inputSchema;
  assert.equal(s.safeParse({ id: 6, tax: 1 }).success, true);
  assert.equal(s.safeParse({ id: 6, status: "paid" }).success, false);
  assert.equal("status" in s.shape, false);
});

test("invoice_update_draft merges over a draft and calls updateInvoice once without status", async () => {
  const { result, calls } = await run(
    "invoice_update_draft",
    { id: 6, notes: "new" },
    { read: { getInvoice: CURRENT_INVOICE } },
  );
  assert.deepEqual(calls, [
    ["getInvoice", 6],
    [
      "updateInvoice",
      {
        id: 6,
        client_id: 3,
        bank_account_id: 2,
        items: [{ description: "Design", quantity: 2, rate: 500 }],
        tax: 10,
        currency: "INR",
        notes: "new",
        due_date: "2026-12-31",
      },
    ],
  ]);
  assert.deepEqual(result, { ok: true });
});

test("invoice_update_draft never forwards status or bank/share data", async () => {
  const { calls } = await run(
    "invoice_update_draft",
    { id: 6, tax: 0, status: "paid" },
    { read: { getInvoice: CURRENT_INVOICE } },
  );
  const sent = calls.find((c) => c[0] === "updateInvoice")[1];
  for (const k of [
    "status",
    "share_token",
    "bank_account",
    "total",
    "subtotal",
  ])
    assert.equal(k in sent, false, k);
  assert.equal(sent.tax, 0);
});

test("invoice_update_draft refuses non-draft invoices without calling updateInvoice", async () => {
  for (const status of ["sent", "paid", "overdue", "cancelled", undefined]) {
    const { result, calls } = await run(
      "invoice_update_draft",
      { id: 6, tax: 1 },
      { read: { getInvoice: { ...CURRENT_INVOICE, status } } },
    );
    assert.equal(typeof result.error, "string", String(status));
    assert.deepEqual(
      calls.map((c) => c[0]),
      ["getInvoice"],
      String(status),
    );
  }
});

// ---- reviews ----

test("review_set_status calls updateReviewStatus(id, status)", async () => {
  const { result, calls } = await run("review_set_status", {
    id: 2,
    status: "rejected",
  });
  assert.deepEqual(calls, [["updateReviewStatus", 2, "rejected"]]);
  assert.deepEqual(result, { ok: true });
  const s = getTool("review_set_status").inputSchema;
  assert.equal(s.safeParse({ id: 1, status: "spam" }).success, false);
  for (const st of ["pending", "approved", "rejected"])
    assert.equal(s.safeParse({ id: 1, status: st }).success, true, st);
});

// ---- linear ----

test("linear_create_issue calls createLinearIssue once and returns id, identifier, url only", async () => {
  const { result, calls } = await run(
    "linear_create_issue",
    { title: "Bug", description: "It breaks" },
    {
      write: {
        createLinearIssue: {
          id: "i1",
          identifier: "MET-1",
          url: "https://linear.app/x/MET-1",
          title: "Bug",
        },
      },
    },
  );
  assert.deepEqual(calls, [
    ["createLinearIssue", { title: "Bug", description: "It breaks" }],
  ]);
  assert.deepEqual(result, {
    ok: true,
    issue: { id: "i1", identifier: "MET-1", url: "https://linear.app/x/MET-1" },
  });
});

test("linear_create_issue: no issue returned is an error", async () => {
  const { result } = await run(
    "linear_create_issue",
    { title: "Bug", description: "d" },
    { write: { createLinearIssue: null } },
  );
  assert.equal(typeof result.error, "string");
});

test("linear_update_status calls updateLinearIssue with the state id it was given", async () => {
  const { result, calls } = await run(
    "linear_update_status",
    { issueId: "i1", stateId: "s9" },
    {
      write: {
        updateLinearIssue: {
          id: "i1",
          identifier: "MET-1",
          url: "u",
          state: { name: "Done", color: "#000" },
        },
      },
    },
  );
  assert.deepEqual(calls, [
    ["updateLinearIssue", { issueId: "i1", stateId: "s9" }],
  ]);
  assert.deepEqual(result, {
    ok: true,
    issue: { id: "i1", identifier: "MET-1", url: "u", state: "Done" },
  });
});

// ---- src/lib/linear.ts: request shapes the routes depend on ----

test("linear helpers send the same GraphQL requests the routes used to", async () => {
  const { createLinearIssue, updateIssue, findOrCreateLabel, linearFetch } =
    await import("../src/lib/linear.ts");
  const sent = [];
  const realFetch = globalThis.fetch;
  process.env.LINEAR_API_KEY = "key-1";
  process.env.LINEAR_TEAM_ID = "team-1";
  let next = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init, body: JSON.parse(init.body) });
    return { json: async () => next.shift() };
  };
  try {
    next = [
      {
        data: {
          issueCreate: { issue: { id: "i", identifier: "M-1", url: "u" } },
        },
      },
    ];
    const issue = await createLinearIssue({
      title: "T",
      description: "D",
      labelIds: ["a"],
    });
    assert.equal(issue.id, "i");
    assert.equal(sent[0].url, "https://api.linear.app/graphql");
    assert.equal(sent[0].init.method, "POST");
    assert.deepEqual(sent[0].init.headers, {
      "Content-Type": "application/json",
      Authorization: "key-1",
    });
    assert.deepEqual(sent[0].body.variables, {
      input: {
        title: "T",
        description: "D",
        teamId: "team-1",
        labelIds: ["a"],
      },
    });

    sent.length = 0;
    next = [{ data: { issueCreate: { issue: { id: "i" } } } }];
    await createLinearIssue({ title: "T", description: "D", labelIds: [] });
    assert.equal(
      "labelIds" in JSON.parse(sent[0].init.body).variables.input,
      false,
    );

    sent.length = 0;
    next = [{ errors: [{ message: "bad" }] }];
    await assert.rejects(
      createLinearIssue({ title: "T", description: "D" }),
      /bad/,
    );

    sent.length = 0;
    next = [{ data: { issueUpdate: { issue: { id: "i" } } } }];
    await updateIssue({ issueId: "i", stateId: "s", comment: "  " });
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].body.variables, {
      id: "i",
      input: { stateId: "s" },
    });

    sent.length = 0;
    next = [
      {
        data: {
          teams: {
            nodes: [
              { id: "t", labels: { nodes: [{ id: "L", name: "mobile" }] } },
            ],
          },
        },
      },
    ];
    assert.equal(await findOrCreateLabel("mobile"), "L");
    assert.deepEqual(sent[0].body, {
      query: sent[0].body.query,
    });

    sent.length = 0;
    await linearFetch("q", { a: 1 });
    assert.deepEqual(sent[0].body, { query: "q", variables: { a: 1 } });
  } finally {
    globalThis.fetch = realFetch;
  }
});
