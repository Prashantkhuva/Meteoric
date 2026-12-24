import test from "node:test";
import assert from "node:assert/strict";
import { deliverReminderOnce } from "../src/lib/follow-up-core.ts";

// resend.ts now refuses to load without the fixed-sender env vars; set them first.
process.env.EMAIL_FROM_NAME ??= "Meteoric";
process.env.EMAIL_FROM_SUPPORT ??= "support@withmeteoric.com";
const { emailErrorName } = await import("../src/lib/email/resend.ts");

// In-memory stand-in for the notifications.dedupe_key unique index.
function makeStore() {
  const rows = new Set();
  const calls = { claim: 0, release: 0, send: 0 };
  return {
    rows,
    calls,
    claim: async (key) => {
      calls.claim++;
      if (rows.has(key)) return false;
      rows.add(key);
      return true;
    },
    release: async (key) => {
      calls.release++;
      rows.delete(key);
    },
  };
}
const KEY = "followup_15m:42:2026-11-25";

test("already claimed: no send, reported as duplicate", async () => {
  const st = makeStore();
  st.rows.add(KEY);
  const send = async () => {
    st.calls.send++;
    return { data: { id: "x" }, error: null };
  };
  const r = await deliverReminderOnce(KEY, {
    claim: st.claim,
    release: st.release,
    send,
  });
  assert.equal(r.outcome, "duplicate");
  assert.equal(st.calls.send, 0);
  assert.equal(st.calls.release, 0);
});

test("provider accepts: counted accepted, claim kept", async () => {
  const st = makeStore();
  const send = async () => {
    st.calls.send++;
    return { data: { id: "re_1" }, error: null };
  };
  const r = await deliverReminderOnce(KEY, {
    claim: st.claim,
    release: st.release,
    send,
  });
  assert.equal(r.outcome, "accepted");
  assert.equal(st.calls.release, 0);
  assert.ok(st.rows.has(KEY));
});

test("provider returns error result: not accepted, claim released", async () => {
  const st = makeStore();
  const send = async () => ({
    data: null,
    error: { name: "application_error", message: "stub failure" },
  });
  const r = await deliverReminderOnce(KEY, {
    claim: st.claim,
    release: st.release,
    send,
  });
  assert.equal(r.outcome, "failed");
  assert.equal(r.reason, "application_error");
  assert.equal(st.calls.release, 1);
  assert.ok(!st.rows.has(KEY));
});

test("send throws: not accepted, claim released", async () => {
  const st = makeStore();
  const send = async () => {
    throw Object.assign(new Error("boom"), { name: "TypeError" });
  };
  const r = await deliverReminderOnce(KEY, {
    claim: st.claim,
    release: st.release,
    send,
  });
  assert.equal(r.outcome, "failed");
  assert.equal(r.reason, "TypeError");
  assert.ok(!st.rows.has(KEY));
});

test("send returns nothing (missing admin address path): not accepted, claim released", async () => {
  const st = makeStore();
  const r = await deliverReminderOnce(KEY, {
    claim: st.claim,
    release: st.release,
    send: async () => undefined,
  });
  assert.equal(r.outcome, "failed");
  assert.equal(r.reason, "no_result");
  assert.ok(!st.rows.has(KEY));
});

test("release itself fails: still reports failed, does not throw", async () => {
  const st = makeStore();
  const r = await deliverReminderOnce(KEY, {
    claim: st.claim,
    release: async () => {
      throw new Error("db down");
    },
    send: async () => ({ error: { name: "application_error" } }),
  });
  assert.equal(r.outcome, "failed");
});

test("failed send is retried by a later run and then accepted", async () => {
  const st = makeStore();
  const failing = async () => ({ error: { name: "application_error" } });
  const ok = async () => ({ data: { id: "re_2" }, error: null });
  assert.equal(
    (
      await deliverReminderOnce(KEY, {
        claim: st.claim,
        release: st.release,
        send: failing,
      })
    ).outcome,
    "failed",
  );
  assert.equal(
    (
      await deliverReminderOnce(KEY, {
        claim: st.claim,
        release: st.release,
        send: ok,
      })
    ).outcome,
    "accepted",
  );
  assert.equal(
    await deliverReminderOnce(KEY, {
      claim: st.claim,
      release: st.release,
      send: ok,
    }).then((r) => r.outcome),
    "duplicate",
  );
});

test("two concurrent runs: exactly one send even when the send is slow", async () => {
  const st = makeStore();
  const send = async () => {
    st.calls.send++;
    await new Promise((r) => setTimeout(r, 30));
    return { data: { id: "re_3" }, error: null };
  };
  const [a, b] = await Promise.all([
    deliverReminderOnce(KEY, { claim: st.claim, release: st.release, send }),
    deliverReminderOnce(KEY, { claim: st.claim, release: st.release, send }),
  ]);
  assert.equal(st.calls.send, 1);
  assert.deepEqual([a.outcome, b.outcome].sort(), ["accepted", "duplicate"]);
});

test("error logs carry only the error name, never the message or recipient", async () => {
  const st = makeStore();
  const logs = [];
  const orig = console.error;
  console.error = (...args) => logs.push(args.map(String).join(" "));
  try {
    await deliverReminderOnce(KEY, {
      claim: st.claim,
      release: st.release,
      send: async () => ({
        error: {
          name: "application_error",
          message: "to customer-private@example.invalid",
        },
      }),
    });
  } finally {
    console.error = orig;
  }
  assert.ok(logs.length >= 1);
  assert.ok(logs.every((l) => !/customer-private|example\.invalid/.test(l)));
});

test("emailErrorName returns the name only", () => {
  assert.equal(
    emailErrorName({ name: "rate_limit_exceeded", message: "to x@y.invalid" }),
    "rate_limit_exceeded",
  );
  assert.equal(emailErrorName(null), "unknown_error");
  assert.equal(emailErrorName("plain string"), "unknown_error");
});
