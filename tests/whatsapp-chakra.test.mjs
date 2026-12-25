import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);

const core = await import("../src/lib/whatsapp/core.ts");
const { sendWhatsapp } = await import("../src/lib/whatsapp/client.ts");
const { processWebhook } = await import("../src/lib/whatsapp/webhook.ts");

const ENV = {
  WHATSAPP_ENABLED: "true",
  CHAKRA_API_TOKEN: "CHAKRA-TOKEN",
  CHAKRA_PLUGIN_ID: "plugin-uuid",
  WHATSAPP_PHONE_NUMBER_ID: "555",
};

const fakeFetch = (res, calls) => async (url, init) => {
  calls.push({ url, init });
  return { ok: res.ok, status: res.ok ? 200 : 400, json: async () => res.json };
};

test("chakra mode: posts to the Chakra wrapper with the bearer token and reads _data.whatsappMessageId", async () => {
  const calls = [];
  const r = await sendWhatsapp(
    { hello: 1 },
    ENV,
    fakeFetch(
      { ok: true, json: { _data: { whatsappMessageId: "wamid.C1" } } },
      calls,
    ),
  );
  assert.deepEqual(r, { ok: true, waMessageId: "wamid.C1" });
  assert.equal(
    calls[0].url,
    "https://api.chakrahq.com/v1/ext/plugin/whatsapp/plugin-uuid/api/v24.0/555/messages",
  );
  assert.equal(calls[0].init.headers.Authorization, "Bearer CHAKRA-TOKEN");
  assert.equal(calls[0].init.body, '{"hello":1}');
});

test("chakra mode: missing plugin id or phone number id sends nothing; kill switch still wins", async () => {
  for (const env of [
    { ...ENV, CHAKRA_PLUGIN_ID: undefined },
    { ...ENV, WHATSAPP_PHONE_NUMBER_ID: undefined },
    { ...ENV, WHATSAPP_ENABLED: "false" },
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
});

test("chakra mode: error answer is returned without the token", async () => {
  const r = await sendWhatsapp(
    {},
    ENV,
    fakeFetch(
      { ok: false, json: { message: "Invalid token CHAKRA-TOKEN" } },
      [],
    ),
  );
  assert.equal(r.ok, false);
  assert.doesNotMatch(JSON.stringify(r), /CHAKRA-TOKEN/);
});

test("chakra mode: pluginId is not allowed to escape the path", async () => {
  const calls = [];
  const r = await sendWhatsapp(
    {},
    { ...ENV, CHAKRA_PLUGIN_ID: "../../evil" },
    fakeFetch({ ok: true, json: {} }, calls),
  );
  assert.equal(r.ok, false);
  assert.equal(calls.length, 0);
});

const hex = (body, secret) =>
  crypto.createHmac("sha256", secret).update(body).digest("hex");

test("verifyChakraSignature: bare hex hmac only", () => {
  const body = '{"a":1}';
  assert.equal(core.verifyChakraSignature(body, hex(body, "s"), "s"), true);
  assert.equal(core.verifyChakraSignature(body, hex(body, "x"), "s"), false);
  assert.equal(
    core.verifyChakraSignature(body + " ", hex(body, "s"), "s"),
    false,
  );
  assert.equal(
    core.verifyChakraSignature(body, "sha256=" + hex(body, "s"), "s"),
    false,
  );
  assert.equal(core.verifyChakraSignature(body, null, "s"), false);
  assert.equal(
    core.verifyChakraSignature(body, hex(body, "s"), undefined),
    false,
  );
});

test("isTrustedWebhook: meta signature, chakra signature or url token; nothing else", () => {
  const body = '{"a":1}';
  const env = {
    WHATSAPP_APP_SECRET: "meta",
    CHAKRA_WEBHOOK_SECRET: "chakra",
    CHAKRA_WEBHOOK_TOKEN: "url-token",
  };
  const t = (o) =>
    core.isTrustedWebhook({
      rawBody: body,
      hubSignature: null,
      chakraSignature: null,
      token: null,
      env,
      ...o,
    });
  assert.equal(t({}), false);
  assert.equal(t({ hubSignature: "sha256=" + hex(body, "meta") }), true);
  assert.equal(t({ chakraSignature: hex(body, "chakra") }), true);
  assert.equal(t({ token: "url-token" }), true);
  assert.equal(t({ token: "wrong" }), false);
  assert.equal(t({ chakraSignature: hex(body, "meta") }), false);
  // an unset secret must never match an empty or missing value
  assert.equal(
    core.isTrustedWebhook({
      rawBody: body,
      hubSignature: null,
      chakraSignature: null,
      token: "",
      env: {},
    }),
    false,
  );
  assert.equal(
    core.isTrustedWebhook({
      rawBody: body,
      hubSignature: null,
      chakraSignature: null,
      token: null,
      env: { CHAKRA_WEBHOOK_TOKEN: "" },
    }),
    false,
  );
});

test("processWebhook: trusted delivery skips the meta signature", async () => {
  const calls = { inbound: [], statuses: [] };
  const store = {
    async insertInbound(r) {
      calls.inbound.push(...r);
    },
    async updateStatus(s) {
      calls.statuses.push(s);
    },
  };
  const rawBody = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              messages: [
                {
                  id: "m1",
                  from: "91",
                  timestamp: "1766664000",
                  type: "text",
                  text: { body: "hi" },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const r = await processWebhook({
    rawBody,
    signature: null,
    secret: undefined,
    trusted: true,
    store,
  });
  assert.equal(r.status, 200);
  assert.equal(calls.inbound[0].body, "hi");
  const bad = await processWebhook({
    rawBody,
    signature: null,
    secret: undefined,
    store,
  });
  assert.equal(bad.status, 401);
});
