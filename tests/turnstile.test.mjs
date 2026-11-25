import test from "node:test";
import assert from "node:assert/strict";
import { verifyTurnstile } from "../src/lib/turnstile.ts";

const KEYS = ["TURNSTILE_SECRET_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY"];
function withEnv(values, fn) {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) {
    if (values[k] === undefined) delete process.env[k];
    else process.env[k] = values[k];
  }
  return Promise.resolve(fn()).finally(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });
}
function stubFetch(json, ok = true) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, body: String(init.body) });
    return { ok, json: async () => json };
  };
  return { fetchFn, calls };
}

test("both keys unset: check is off and no request is made (production today)", async () => {
  await withEnv({}, async () => {
    const { fetchFn, calls } = stubFetch({ success: true });
    assert.equal(await verifyTurnstile("tok", "1.2.3.4", { fetchFn }), "disabled");
    assert.equal(calls.length, 0);
  });
});

test("only the site key is set: refused, never silently skipped", async () => {
  await withEnv({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site" }, async () => {
    const { fetchFn, calls } = stubFetch({ success: true });
    assert.equal(await verifyTurnstile("tok", null, { fetchFn }), "failed");
    assert.equal(calls.length, 0);
  });
});

test("only the secret is set: refused, no request is made", async () => {
  await withEnv({ TURNSTILE_SECRET_KEY: "secret" }, async () => {
    const { fetchFn, calls } = stubFetch({ success: true });
    assert.equal(await verifyTurnstile("tok", null, { fetchFn }), "failed");
    assert.equal(calls.length, 0);
  });
});

test("both keys set: missing token is refused without a request", async () => {
  await withEnv({ TURNSTILE_SECRET_KEY: "secret", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site" }, async () => {
    const { fetchFn, calls } = stubFetch({ success: true });
    assert.equal(await verifyTurnstile("", null, { fetchFn }), "failed");
    assert.equal(calls.length, 0);
  });
});

test("both keys set: Cloudflare success is ok, failure is failed, outage is unavailable", async () => {
  await withEnv({ TURNSTILE_SECRET_KEY: "secret", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site" }, async () => {
    const ok = stubFetch({ success: true });
    assert.equal(await verifyTurnstile("tok", "1.2.3.4", { fetchFn: ok.fetchFn }), "ok");
    assert.match(ok.calls[0].body, /secret=secret/);
    const bad = stubFetch({ success: false });
    assert.equal(await verifyTurnstile("tok", null, { fetchFn: bad.fetchFn }), "failed");
    const down = stubFetch({}, false);
    assert.equal(await verifyTurnstile("tok", null, { fetchFn: down.fetchFn }), "unavailable");
  });
});
