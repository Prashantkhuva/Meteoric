import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFile } from "node:fs/promises";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);

const core = await import("../src/lib/whatsapp/core.ts");
const { sendWhatsapp } = await import("../src/lib/whatsapp/client.ts");
const { processWebhook } = await import("../src/lib/whatsapp/webhook.ts");

const SECRET = "app-secret";
const sign = (body, secret = SECRET) =>
  "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

test("verifySignature: valid, tampered body, wrong secret, missing or malformed header", () => {
  const body = '{"a":1}';
  assert.equal(core.verifySignature(body, sign(body), SECRET), true);
  assert.equal(core.verifySignature(body + " ", sign(body), SECRET), false);
  assert.equal(core.verifySignature(body, sign(body, "other"), SECRET), false);
  assert.equal(core.verifySignature(body, null, SECRET), false);
  assert.equal(core.verifySignature(body, "sha256=abc", SECRET), false);
  assert.equal(core.verifySignature(body, "abc", SECRET), false);
  assert.equal(core.verifySignature(body, sign(body), undefined), false);
  assert.equal(core.verifySignature("", sign(""), SECRET), false);
});

test("verifyChallenge echoes only for subscribe + the right token", () => {
  const p = (o) => new URLSearchParams(o);
  const ok = {
    "hub.mode": "subscribe",
    "hub.verify_token": "tok",
    "hub.challenge": "12345",
  };
  assert.equal(core.verifyChallenge(p(ok), "tok"), "12345");
  assert.equal(
    core.verifyChallenge(p({ ...ok, "hub.verify_token": "no" }), "tok"),
    null,
  );
  assert.equal(
    core.verifyChallenge(p({ ...ok, "hub.mode": "x" }), "tok"),
    null,
  );
  assert.equal(core.verifyChallenge(p(ok), undefined), null);
  assert.equal(core.verifyChallenge(p(ok), ""), null);
  assert.equal(
    core.verifyChallenge(p({ "hub.mode": "subscribe" }), "tok"),
    null,
  );
});

test("inServiceWindow: open under 24h, closed at 24h, closed with no inbound", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  const ago = (h) => new Date(now.getTime() - h * 3600e3).toISOString();
  assert.equal(core.inServiceWindow(ago(1), now), true);
  assert.equal(core.inServiceWindow(ago(23.99), now), true);
  assert.equal(core.inServiceWindow(ago(24), now), false);
  assert.equal(core.inServiceWindow(ago(30), now), false);
  assert.equal(core.inServiceWindow(null, now), false);
  assert.equal(core.inServiceWindow("not a date", now), false);
});

const payload = (value) => ({ entry: [{ changes: [{ value }] }] });

test("parseWebhook: text, button, interactive and media inbound", () => {
  const { inbound, statuses } = core.parseWebhook(
    payload({
      contacts: [{ wa_id: "919800000001", profile: { name: "Asha" } }],
      messages: [
        {
          id: "m1",
          from: "919800000001",
          timestamp: "1766664000",
          type: "text",
          text: { body: "hi" },
        },
        {
          id: "m2",
          from: "919800000001",
          timestamp: "1766664001",
          type: "button",
          button: { text: "Yes" },
        },
        {
          id: "m3",
          from: "919800000001",
          timestamp: "1766664002",
          type: "interactive",
          interactive: { button_reply: { title: "Pay" } },
        },
        {
          id: "m4",
          from: "919800000001",
          timestamp: "1766664003",
          type: "image",
        },
      ],
    }),
  );
  assert.equal(statuses.length, 0);
  assert.deepEqual(
    inbound.map((m) => [m.waMessageId, m.body]),
    [
      ["m1", "hi"],
      ["m2", "Yes"],
      ["m3", "Pay"],
      ["m4", "[image]"],
    ],
  );
  assert.equal(inbound[0].profileName, "Asha");
  assert.equal(inbound[0].createdAt, new Date(1766664000 * 1000).toISOString());
});

test("parseWebhook: statuses keep known values and the first error code", () => {
  const { inbound, statuses } = core.parseWebhook(
    payload({
      statuses: [
        { id: "w1", status: "delivered", recipient_id: "919800000001" },
        {
          id: "w2",
          status: "failed",
          recipient_id: "919800000001",
          errors: [{ code: 131047 }],
        },
        { id: "w3", status: "weird" },
      ],
    }),
  );
  assert.equal(inbound.length, 0);
  assert.deepEqual(
    statuses.map((s) => [s.waMessageId, s.status, s.errorCode]),
    [
      ["w1", "delivered", null],
      ["w2", "failed", "131047"],
    ],
  );
});

test("parseWebhook: junk payloads yield nothing and do not throw", () => {
  for (const junk of [
    null,
    undefined,
    5,
    "x",
    [],
    {},
    { entry: "x" },
    { entry: [null] },
    payload({ messages: [{}] }),
  ]) {
    assert.deepEqual(core.parseWebhook(junk), { inbound: [], statuses: [] });
  }
});

test("payload builders", () => {
  assert.deepEqual(core.textPayload("91", "hey"), {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: "91",
    type: "text",
    text: { body: "hey", preview_url: false },
  });
  const t = core.templatePayload("91", "invoice_ready", "en", [
    "Asha",
    "INV-1",
  ]);
  assert.equal(t.template.name, "invoice_ready");
  assert.deepEqual(t.template.components[0].parameters, [
    { type: "text", text: "Asha" },
    { type: "text", text: "INV-1" },
  ]);
  assert.equal(
    "components" in core.templatePayload("91", "hello_world", "en_US").template,
    false,
  );
  const d = core.documentPayload(
    "91",
    "https://x/y.pdf",
    "INV-1.pdf",
    "Your invoice",
  );
  assert.deepEqual(d.document, {
    link: "https://x/y.pdf",
    filename: "INV-1.pdf",
    caption: "Your invoice",
  });
  assert.equal(
    "caption" in
      core.documentPayload("91", "https://x/y.pdf", "a.pdf").document,
    false,
  );
});

const ENV = {
  WHATSAPP_ENABLED: "true",
  WHATSAPP_TOKEN: "TOKEN-123",
  WHATSAPP_PHONE_NUMBER_ID: "555",
};
const fakeFetch =
  (res, calls = []) =>
  async (url, init) => {
    calls.push({ url, init });
    return {
      ok: res.ok,
      status: res.status ?? (res.ok ? 200 : 400),
      json: async () => res.json,
    };
  };

test("sendWhatsapp: kill switch and missing config send nothing", async () => {
  for (const env of [
    {},
    { ...ENV, WHATSAPP_ENABLED: "false" },
    { ...ENV, WHATSAPP_ENABLED: "TRUE" },
  ]) {
    const calls = [];
    const r = await sendWhatsapp(
      {},
      env,
      fakeFetch({ ok: true, json: {} }, calls),
    );
    assert.equal(r.ok, false);
    assert.equal(calls.length, 0);
  }
  const calls = [];
  const r = await sendWhatsapp(
    {},
    { WHATSAPP_ENABLED: "true" },
    fakeFetch({ ok: true, json: {} }, calls),
  );
  assert.deepEqual(r, { ok: false, error: "WhatsApp is not configured." });
  assert.equal(calls.length, 0);
});

test("sendWhatsapp: success returns the message id, request shape is right", async () => {
  const calls = [];
  const r = await sendWhatsapp(
    { hello: 1 },
    ENV,
    fakeFetch({ ok: true, json: { messages: [{ id: "wamid.X" }] } }, calls),
  );
  assert.deepEqual(r, { ok: true, waMessageId: "wamid.X" });
  assert.equal(calls[0].url, "https://graph.facebook.com/v23.0/555/messages");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, "Bearer TOKEN-123");
  assert.equal(calls[0].init.body, '{"hello":1}');
});

test("sendWhatsapp: API error and network failure never leak the token", async () => {
  const bad = await sendWhatsapp(
    {},
    ENV,
    fakeFetch({
      ok: false,
      status: 400,
      json: { error: { message: "Recipient not in allowed list" } },
    }),
  );
  assert.deepEqual(bad, { ok: false, error: "Recipient not in allowed list" });
  const net = await sendWhatsapp({}, ENV, async () => {
    throw new Error("boom TOKEN-123");
  });
  assert.deepEqual(net, { ok: false, error: "WhatsApp API unreachable." });
  assert.equal(JSON.stringify([bad, net]).includes("TOKEN-123"), false);
});

function fakeStore(overrides = {}) {
  const calls = { inbound: [], statuses: [] };
  return {
    calls,
    insertInbound: async (rows) => {
      calls.inbound.push(...rows);
    },
    updateStatus: async (s) => {
      calls.statuses.push(s);
    },
    ...overrides,
  };
}

test("processWebhook: bad signature stores nothing and answers 401", async () => {
  const store = fakeStore();
  const rawBody = JSON.stringify(
    payload({
      messages: [{ id: "m1", from: "91", type: "text", text: { body: "x" } }],
    }),
  );
  const r = await processWebhook({
    rawBody,
    signature: sign(rawBody, "wrong"),
    secret: SECRET,
    store,
  });
  assert.equal(r.status, 401);
  assert.equal(store.calls.inbound.length, 0);
});

test("processWebhook: valid delivery stores inbound and statuses, answers 200", async () => {
  const store = fakeStore();
  const rawBody = JSON.stringify(
    payload({
      messages: [
        {
          id: "m1",
          from: "91",
          timestamp: "1766664000",
          type: "text",
          text: { body: "hello" },
        },
      ],
      statuses: [{ id: "w1", status: "read", recipient_id: "91" }],
    }),
  );
  const r = await processWebhook({
    rawBody,
    signature: sign(rawBody),
    secret: SECRET,
    store,
  });
  assert.equal(r.status, 200);
  assert.equal(store.calls.inbound[0].body, "hello");
  assert.equal(store.calls.statuses[0].status, "read");
});

test("processWebhook: invalid json answers 400, store failure answers 500 so Meta retries", async () => {
  const bad = "not json";
  const r400 = await processWebhook({
    rawBody: bad,
    signature: sign(bad),
    secret: SECRET,
    store: fakeStore(),
  });
  assert.equal(r400.status, 400);
  const rawBody = JSON.stringify(
    payload({
      messages: [{ id: "m1", from: "91", type: "text", text: { body: "x" } }],
    }),
  );
  const store = fakeStore({
    insertInbound: async () => {
      throw new Error("db down");
    },
  });
  const r500 = await processWebhook({
    rawBody,
    signature: sign(rawBody),
    secret: SECRET,
    store,
  });
  assert.equal(r500.status, 500);
});

test("migration: RLS on, role-based policies, no broad auth.role policy, FKs never block deletes", async () => {
  const sql = await readFile(
    "supabase/proposed/whatsapp/01_whatsapp_messages.sql",
    "utf8",
  );
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /app_has_permission\('view'\)/);
  assert.match(sql, /app_has_permission\('write'\)/);
  assert.doesNotMatch(sql, /auth\.role\(\)/);
  assert.doesNotMatch(sql, /to anon|to public/i);
  assert.doesNotMatch(sql, /for delete/i);
  assert.match(sql, /leads \(id\) on delete set null/);
  assert.match(sql, /clients \(id\) on delete set null/);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  const rollback = await readFile(
    "supabase/proposed/whatsapp/01_whatsapp_messages_rollback.sql",
    "utf8",
  );
  assert.match(rollback, /drop table if exists public\.whatsapp_messages/);
});
