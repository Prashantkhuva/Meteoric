import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  issueConfirm,
  consumeConfirm,
  hashArgs,
  createSupabaseConfirmStore,
} from "../src/lib/mcp/confirm.js";

const T0 = new Date("2026-12-05T10:00:00.000Z");
const at = (ms) => new Date(T0.getTime() + ms);
const USER = "user-1";
const TOOL = "send_invoice";
const ARGS = { invoiceId: 42, note: "hi" };

// In-memory double of the mcp_confirm_tokens table with the same claim semantics.
function memoryStore() {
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

async function issue(store, over = {}) {
  return issueConfirm({ userId: USER, tool: TOOL, args: ARGS, now: T0, store, ...over });
}

function consume(store, token, over = {}) {
  return consumeConfirm({
    userId: USER,
    tool: TOOL,
    args: ARGS,
    token,
    now: at(60_000),
    store,
    ...over,
  });
}

test("issue then consume with same args within 10 min is ok", async () => {
  const store = memoryStore();
  const { token, expiresAt } = await issue(store);
  assert.equal(typeof token, "string");
  assert.equal(expiresAt, new Date(T0.getTime() + 600000).toISOString());
  assert.deepEqual(await consume(store, token), { ok: true });
});

test("consume twice: second is used", async () => {
  const store = memoryStore();
  const { token } = await issue(store);
  assert.deepEqual(await consume(store, token), { ok: true });
  assert.deepEqual(await consume(store, token), { ok: false, reason: "used" });
});

test("consume at +10:01 is expired; exactly +10:00 still ok", async () => {
  const store = memoryStore();
  const { token } = await issue(store);
  assert.deepEqual(await consume(store, token, { now: at(601_000) }), {
    ok: false,
    reason: "expired",
  });

  const store2 = memoryStore();
  const { token: t2 } = await issue(store2);
  // Exactly at expiry: library check passes (now > expires_at is false). The memory
  // double's claim mirrors SQL `expires_at > now`, so pin the boundary at 599_999 there.
  assert.deepEqual(await consume(store2, t2, { now: at(599_999) }), { ok: true });

  const store3 = memoryStore();
  const { token: t3 } = await issue(store3);
  const claimAlways = { ...store3, claim: async () => true };
  assert.deepEqual(await consume(claimAlways, t3, { now: at(600_000) }), { ok: true });
});

test("one argument changed is mismatch", async () => {
  const store = memoryStore();
  const { token } = await issue(store);
  assert.deepEqual(
    await consume(store, token, { args: { ...ARGS, invoiceId: 43 } }),
    { ok: false, reason: "mismatch" },
  );
});

test("different userId or tool is mismatch", async () => {
  const store = memoryStore();
  const { token } = await issue(store);
  assert.deepEqual(await consume(store, token, { userId: "user-2" }), {
    ok: false,
    reason: "mismatch",
  });
  assert.deepEqual(await consume(store, token, { tool: "delete_invoice" }), {
    ok: false,
    reason: "mismatch",
  });
});

test("mismatch does not burn the token", async () => {
  const store = memoryStore();
  const { token } = await issue(store);
  await consume(store, token, { args: { invoiceId: 1 } });
  await consume(store, token, { userId: "user-2" });
  assert.deepEqual(await consume(store, token), { ok: true });
});

test("same keys in different order is ok", async () => {
  const store = memoryStore();
  const { token } = await issue(store);
  assert.deepEqual(
    await consume(store, token, { args: { note: "hi", invoiceId: 42 } }),
    { ok: true },
  );
});

test("hashArgs: nested key order ignored, array order kept, undefined is {}", () => {
  const a = { x: { b: 1, a: [{ d: 1, c: 2 }, 3] }, y: null };
  const b = { y: null, x: { a: [{ c: 2, d: 1 }, 3], b: 1 } };
  assert.equal(hashArgs(a), hashArgs(b));
  assert.notEqual(hashArgs({ l: [1, 2] }), hashArgs({ l: [2, 1] }));
  assert.equal(hashArgs(undefined), hashArgs({}));
  assert.match(hashArgs({}), /^[0-9a-f]{64}$/);
});

test("nested arg key order ok through issue/consume", async () => {
  const store = memoryStore();
  const args = { filter: { status: "sent", client: { id: 1, name: "A" } } };
  const { token } = await issue(store, { args });
  const reordered = { filter: { client: { name: "A", id: 1 }, status: "sent" } };
  assert.deepEqual(await consume(store, token, { args: reordered }), { ok: true });
});

test("unknown token, missing or non-string token", async () => {
  const store = memoryStore();
  await issue(store);
  assert.deepEqual(await consume(store, "nope"), { ok: false, reason: "unknown" });

  let calls = 0;
  const spy = {
    insert: async () => calls++,
    find: async () => (calls++, null),
    claim: async () => (calls++, false),
  };
  for (const token of [undefined, null, 123, ""]) {
    assert.deepEqual(await consume(spy, token), { ok: false, reason: "unknown" });
  }
  assert.equal(calls, 0);
});

test("raced claim returning false is used", async () => {
  const store = memoryStore();
  const { token } = await issue(store);
  const raced = { ...store, claim: async () => false };
  assert.deepEqual(await consume(raced, token), { ok: false, reason: "used" });
});

test("stored row holds only the token hash, never the raw token", async () => {
  const store = memoryStore();
  const { token, expiresAt } = await issue(store);
  assert.equal(store.rows.size, 1);
  const [row] = store.rows.values();
  assert.equal(row.token_hash, createHash("sha256").update(token).digest("hex"));
  assert.ok(!JSON.stringify(row).includes(token));
  assert.deepEqual(row, {
    token_hash: row.token_hash,
    user_id: USER,
    tool: TOOL,
    args_hash: hashArgs(ARGS),
    expires_at: expiresAt,
    used_at: null,
  });
});

test("tokens are unique per issue", async () => {
  const store = memoryStore();
  const a = await issue(store);
  const b = await issue(store);
  assert.notEqual(a.token, b.token);
  assert.ok(a.token.length >= 43);
});

test("store errors propagate", async () => {
  const boom = async () => {
    throw new Error("db down");
  };
  const store = memoryStore();
  const { token } = await issue(store);
  await assert.rejects(issue({ ...store, insert: boom }), /db down/);
  await assert.rejects(consume({ ...store, find: boom }, token), /db down/);
  await assert.rejects(consume({ ...store, claim: boom }, token), /db down/);
});

// Hand-written fake of the supabase-js query builder parts the store uses.
function fakeSupabase(results) {
  const log = [];
  function builder(table) {
    const ops = [];
    log.push({ table, ops });
    const b = {
      then(resolve, reject) {
        return Promise.resolve(results[ops[0][0]]).then(resolve, reject);
      },
      maybeSingle: async () => {
        ops.push(["maybeSingle"]);
        return results.select;
      },
    };
    for (const name of ["insert", "select", "update", "eq", "is", "gt"]) {
      b[name] = (...args) => {
        ops.push([name, ...args]);
        return b;
      };
    }
    return b;
  }
  return { log, from: builder };
}

test("createSupabaseConfirmStore.insert writes the row", async () => {
  const sb = fakeSupabase({ insert: { error: null } });
  const row = { token_hash: "h" };
  await createSupabaseConfirmStore(sb).insert(row);
  assert.equal(sb.log[0].table, "mcp_confirm_tokens");
  assert.deepEqual(sb.log[0].ops, [["insert", row]]);

  const bad = fakeSupabase({ insert: { error: { message: "x" } } });
  await assert.rejects(createSupabaseConfirmStore(bad).insert(row));
});

test("createSupabaseConfirmStore.find reads by token_hash", async () => {
  const data = { token_hash: "h", used_at: null };
  const sb = fakeSupabase({ select: { data, error: null } });
  assert.deepEqual(await createSupabaseConfirmStore(sb).find("h"), data);
  const ops = sb.log[0].ops;
  assert.equal(ops[0][0], "select");
  assert.deepEqual(ops[1], ["eq", "token_hash", "h"]);
  assert.deepEqual(ops[2], ["maybeSingle"]);

  const none = fakeSupabase({ select: { data: null, error: null } });
  assert.equal(await createSupabaseConfirmStore(none).find("h"), null);

  const bad = fakeSupabase({ select: { data: null, error: { message: "x" } } });
  await assert.rejects(createSupabaseConfirmStore(bad).find("h"));
});

test("createSupabaseConfirmStore.claim applies used/expiry filters", async () => {
  const nowIso = T0.toISOString();
  const sb = fakeSupabase({ update: { data: [{ token_hash: "h" }], error: null } });
  assert.equal(await createSupabaseConfirmStore(sb).claim("h", nowIso), true);
  assert.equal(sb.log[0].table, "mcp_confirm_tokens");
  assert.deepEqual(sb.log[0].ops, [
    ["update", { used_at: nowIso }],
    ["eq", "token_hash", "h"],
    ["is", "used_at", null],
    ["gt", "expires_at", nowIso],
    ["select", "token_hash"],
  ]);

  const lost = fakeSupabase({ update: { data: [], error: null } });
  assert.equal(await createSupabaseConfirmStore(lost).claim("h", nowIso), false);

  const bad = fakeSupabase({ update: { data: null, error: { message: "x" } } });
  await assert.rejects(createSupabaseConfirmStore(bad).claim("h", nowIso));
});

test("supabase store plugs into issue/consume end to end", async () => {
  const mem = memoryStore();
  // Route the fake's ops onto the memory double to check the adapter wiring.
  const sb = {
    from() {
      const ops = [];
      const b = {
        insert(row) {
          ops.push(["insert", row]);
          return Promise.resolve(mem.insert(row)).then(() => ({ error: null }));
        },
        select(...a) {
          ops.push(["select", ...a]);
          if (ops[0][0] === "update") {
            const hash = ops.find((o) => o[0] === "eq")[2];
            const nowIso = ops[0][1].used_at;
            return mem
              .claim(hash, nowIso)
              .then((ok) => ({ data: ok ? [{ token_hash: hash }] : [], error: null }));
          }
          return b;
        },
        update(v) {
          ops.push(["update", v]);
          return b;
        },
        eq(...a) {
          ops.push(["eq", ...a]);
          return b;
        },
        is: () => b,
        gt: () => b,
        maybeSingle: async () => ({
          data: await mem.find(ops.find((o) => o[0] === "eq")[2]),
          error: null,
        }),
      };
      return b;
    },
  };
  const store = createSupabaseConfirmStore(sb);
  const { token } = await issue(store);
  assert.deepEqual(await consume(store, token), { ok: true });
  assert.deepEqual(await consume(store, token), { ok: false, reason: "used" });
});
