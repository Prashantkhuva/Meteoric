import { test } from "node:test";
import assert from "node:assert/strict";
import {
  redactArgs,
  writeAudit,
  createSupabaseAuditStore,
} from "../src/lib/mcp/audit.js";

const KEYS = [
  "apiKey",
  "client_secret",
  "accessToken",
  "password",
  "account_number",
  "ifsc",
  "iban",
  "routing_number",
  "swift_bic",
  "upi_id",
];

test("sensitive keys are redacted whatever the value type", () => {
  for (const key of KEYS) {
    for (const value of ["x", 123, { a: 1 }, [1], null, true]) {
      assert.deepEqual(redactArgs({ [key]: value }), { [key]: "[redacted]" }, key);
    }
  }
});

test("key match is case-insensitive", () => {
  assert.deepEqual(
    redactArgs({ API_KEY: "a", Account_Number: "b", IFSC: "c", Upi_Id: "d" }),
    { API_KEY: "[redacted]", Account_Number: "[redacted]", IFSC: "[redacted]", Upi_Id: "[redacted]" },
  );
});

test("other keys and scalars pass through", () => {
  assert.deepEqual(redactArgs({ name: "Acme", amount: 500, paid: false, note: null }), {
    name: "Acme",
    amount: 500,
    paid: false,
    note: null,
  });
});

test("undefined/null args become {}", () => {
  assert.deepEqual(redactArgs(undefined), {});
  assert.deepEqual(redactArgs(null), {});
});

test("strings over 200 chars truncated with marker", () => {
  const long = "a".repeat(250);
  assert.equal(redactArgs({ s: long }).s, "a".repeat(200) + "…[truncated 50 chars]");
  const exact = "b".repeat(200);
  assert.equal(redactArgs({ s: exact }).s, exact);
});

test("9+ digit runs in values masked to last 4, 8 digits left alone", () => {
  assert.equal(redactArgs({ note: "acct 123456789012 ok" }).note, "acct ****9012 ok");
  assert.equal(redactArgs({ note: "123456789" }).note, "****6789");
  assert.equal(redactArgs({ note: "ref 12345678" }).note, "ref 12345678");
  assert.equal(redactArgs({ note: "a 1234567890 b 9876543210" }).note, "a ****7890 b ****3210");
});

test("nested objects and arrays of objects handled, order kept", () => {
  const out = redactArgs({
    client: { name: "A", bank: { ifsc: "HDFC0001", memo: "pay 1111222233334444" } },
    items: [{ token: "t" }, { desc: "acct 999988887777" }, "plain"],
  });
  assert.deepEqual(out, {
    client: { name: "A", bank: { ifsc: "[redacted]", memo: "pay ****4444" } },
    items: [{ token: "[redacted]" }, { desc: "acct ****7777" }, "plain"],
  });
});

test("masking applies before truncation", () => {
  // Digits straddle the 200-char cut: masked first (303 chars), so no raw digits survive.
  const s = "x".repeat(195) + "1234567890123" + "y".repeat(100);
  const out = redactArgs({ s }).s;
  assert.equal(out, "x".repeat(195) + "****0" + "…[truncated 103 chars]");
  assert.doesNotMatch(out, /12345/);
});

test("depth capped at 10", () => {
  let deep = { leaf: 1 };
  for (let i = 0; i < 12; i++) deep = { n: deep };
  let out = redactArgs(deep);
  let levels = 0;
  while (typeof out === "object") {
    out = out.n;
    levels++;
  }
  assert.equal(out, "[depth limit]");
  assert.equal(levels, 10);
});

test("input is not mutated", () => {
  const input = { password: "p", nested: { note: "1234567890", list: [{ token: "t" }] } };
  const copy = structuredClone(input);
  redactArgs(input);
  assert.deepEqual(input, copy);
});

const ENTRY = {
  userId: "u-1",
  clientId: "c-1",
  tool: "list_invoices",
  tier: "read",
  args: { token: "secret-value", note: "acct 123456789012" },
  outcome: "ok",
  durationMs: 42,
};

test("writeAudit maps entry to a redacted row", async () => {
  const rows = [];
  await writeAudit(ENTRY, { insert: async (row) => rows.push(row) });
  assert.deepEqual(rows, [
    {
      user_id: "u-1",
      client_id: "c-1",
      tool: "list_invoices",
      tier: "read",
      args_redacted: { token: "[redacted]", note: "acct ****9012" },
      outcome: "ok",
      duration_ms: 42,
    },
  ]);
});

test("writeAudit fills missing optional fields with null", async () => {
  const rows = [];
  await writeAudit({ outcome: "rejected" }, { insert: async (row) => rows.push(row) });
  assert.deepEqual(rows, [
    {
      user_id: null,
      client_id: null,
      tool: null,
      tier: null,
      args_redacted: {},
      outcome: "rejected",
      duration_ms: null,
    },
  ]);
});

async function withConsoleSpy(fn) {
  const calls = [];
  const orig = console.error;
  console.error = (...a) => calls.push(a);
  try {
    await fn();
  } finally {
    console.error = orig;
  }
  return calls;
}

function assertSafeLog(calls) {
  assert.equal(calls.length, 1);
  const text = calls[0].map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
  assert.match(text, /list_invoices/);
  assert.match(text, /ok/);
  assert.doesNotMatch(text, /secret-value|123456789012|9012|boom-detail/);
  assert.ok(calls[0].every((a) => !(a instanceof Error)));
}

test("writeAudit swallows a sync-throwing store", async () => {
  const calls = await withConsoleSpy(async () => {
    const r = await writeAudit(ENTRY, {
      insert() {
        throw new Error("boom-detail secret-value");
      },
    });
    assert.equal(r, undefined);
  });
  assertSafeLog(calls);
});

test("writeAudit swallows a rejecting store", async () => {
  const calls = await withConsoleSpy(async () => {
    await writeAudit(ENTRY, {
      insert: () => Promise.reject(new Error("boom-detail secret-value")),
    });
  });
  assertSafeLog(calls);
});

test("createSupabaseAuditStore inserts into mcp_audit_log", async () => {
  const seen = [];
  const fake = {
    from(table) {
      return { insert: async (row) => (seen.push([table, row]), { error: null }) };
    },
  };
  await createSupabaseAuditStore(fake).insert({ outcome: "ok" });
  assert.deepEqual(seen, [["mcp_audit_log", { outcome: "ok" }]]);
});

test("createSupabaseAuditStore throws on error", async () => {
  const fake = { from: () => ({ insert: async () => ({ error: { message: "x" } }) }) };
  await assert.rejects(createSupabaseAuditStore(fake).insert({}));
});

function listFake(result) {
  const seen = [];
  const chain = {
    select(cols) {
      seen.push(["select", cols]);
      return chain;
    },
    eq(col, val) {
      seen.push(["eq", col, val]);
      return chain;
    },
    order(col, opts) {
      seen.push(["order", col, opts]);
      return chain;
    },
    limit(n) {
      seen.push(["limit", n]);
      return Promise.resolve(result);
    },
  };
  return {
    seen,
    from(table) {
      seen.push(["from", table]);
      return chain;
    },
  };
}

test("listRecent filters by user, newest first, limited", async () => {
  const rows = [{ tool: "a" }];
  const fake = listFake({ data: rows, error: null });
  assert.deepEqual(await createSupabaseAuditStore(fake).listRecent("u-1", 7), rows);
  assert.deepEqual(fake.seen, [
    ["from", "mcp_audit_log"],
    ["select", "created_at, client_id, tool, tier, outcome, duration_ms, args_redacted"],
    ["eq", "user_id", "u-1"],
    ["order", "created_at", { ascending: false }],
    ["limit", 7],
  ]);
});

test("listRecent returns [] for null data", async () => {
  const fake = listFake({ data: null, error: null });
  assert.deepEqual(await createSupabaseAuditStore(fake).listRecent("u-1", 5), []);
});

test("listRecent throws a fixed message on error", async () => {
  const fake = listFake({ data: null, error: { message: "db secret detail" } });
  await assert.rejects(createSupabaseAuditStore(fake).listRecent("u-1", 5), {
    message: "Audit list failed",
  });
});
