import test from "node:test";
import assert from "node:assert/strict";
import { verifyTurnstile } from "../src/lib/turnstile.ts";

const res = (status, body) => async () => new Response(JSON.stringify(body), { status });
const opts = (fetchFn) => ({ secret: "s", fetchFn });

test("no secret configured -> disabled (check off)", async () => assert.equal(await verifyTurnstile("t", null, { secret: "" }), "disabled"));
test("secret set but token missing/oversized -> failed (reject)", async () => {
  assert.equal(await verifyTurnstile("", null, opts(res(200, { success: true }))), "failed");
  assert.equal(await verifyTurnstile(undefined, null, opts(res(200, { success: true }))), "failed");
  assert.equal(await verifyTurnstile("x".repeat(5000), null, opts(res(200, { success: true }))), "failed");
});
test("Cloudflare says success -> ok; says false -> failed", async () => {
  assert.equal(await verifyTurnstile("t", "1.2.3.4", opts(res(200, { success: true }))), "ok");
  assert.equal(await verifyTurnstile("t", null, opts(res(200, { success: false, "error-codes": ["invalid-input-response"] }))), "failed");
});
test("Cloudflare down / 5xx / garbage / timeout -> unavailable (keep enquiry, degraded mode)", async () => {
  assert.equal(await verifyTurnstile("t", null, opts(res(500, {}))), "unavailable");
  assert.equal(await verifyTurnstile("t", null, opts(res(200, { nope: 1 }))), "unavailable");
  assert.equal(await verifyTurnstile("t", null, opts(async () => { throw new Error("network"); })), "unavailable");
  assert.equal(await verifyTurnstile("t", null, { secret: "s", timeoutMs: 20, fetchFn: (_u, init) => new Promise((_r, rej) => init.signal.addEventListener("abort", () => rej(new Error("aborted")))) }), "unavailable");
});
test("request carries secret, response token and remote ip", async () => {
  let seen;
  await verifyTurnstile("tok", "9.9.9.9", { secret: "sek", fetchFn: async (url, init) => { seen = { url, body: init.body.toString() }; return new Response('{"success":true}'); } });
  assert.match(seen.url, /challenges\.cloudflare\.com\/turnstile\/v0\/siteverify/);
  assert.match(seen.body, /secret=sek/); assert.match(seen.body, /response=tok/); assert.match(seen.body, /remoteip=9\.9\.9\.9/);
});
