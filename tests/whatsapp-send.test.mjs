import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);
const { sendWhatsappMessage } = await import("../src/lib/whatsapp/send.ts");
const { groupConversations } = await import("../src/lib/whatsapp/threads.ts");

const NOW = new Date("2026-12-25T12:00:00Z");
const hoursAgo = (h) => new Date(NOW.getTime() - h * 3600e3).toISOString();

function deps(over = {}) {
  const calls = { send: [], insert: [] };
  return {
    calls,
    lastInboundAt: async () => hoursAgo(1),
    insertOutbound: async (row) => {
      calls.insert.push(row);
    },
    send: async (payload) => {
      calls.send.push(payload);
      return { ok: true, waMessageId: "wamid.OUT1" };
    },
    now: () => NOW,
    template: { name: "hello_world", language: "en_US" },
    ...over,
  };
}

test("text inside the 24h window sends and logs the outbound row", async () => {
  const d = deps();
  const r = await sendWhatsappMessage(
    { to: "98765 43210", kind: "text", text: "  Hi there  " },
    "user-1",
    d,
  );
  assert.deepEqual(r, {
    ok: true,
    waId: "919876543210",
    waMessageId: "wamid.OUT1",
    logged: true,
  });
  assert.equal(d.calls.send[0].to, "919876543210");
  assert.equal(d.calls.send[0].text.body, "Hi there");
  assert.deepEqual(d.calls.insert[0], {
    wa_message_id: "wamid.OUT1",
    direction: "outbound",
    wa_id: "919876543210",
    message_type: "text",
    body: "Hi there",
    status: "accepted",
    sent_by: "user-1",
  });
});

test("text with no inbound or an old inbound is refused and nothing is sent", async () => {
  for (const last of [null, hoursAgo(24), hoursAgo(50)]) {
    const d = deps({ lastInboundAt: async () => last });
    const r = await sendWhatsappMessage(
      { to: "9876543210", kind: "text", text: "hi" },
      "u",
      d,
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, "window_closed");
    assert.equal(d.calls.send.length, 0);
    assert.equal(d.calls.insert.length, 0);
  }
});

test("invalid phone and invalid text are refused before any lookup or send", async () => {
  const d = deps();
  const badPhone = await sendWhatsappMessage(
    { to: "12345", kind: "text", text: "hi" },
    "u",
    d,
  );
  assert.equal(badPhone.code, "invalid_phone");
  for (const text of ["", "   ", "x".repeat(1001)]) {
    const r = await sendWhatsappMessage(
      { to: "9876543210", kind: "text", text },
      "u",
      d,
    );
    assert.equal(r.code, "invalid_text");
  }
  assert.equal(d.calls.send.length, 0);
});

test("template needs explicit consent, then sends the configured template", async () => {
  const d = deps({ lastInboundAt: async () => null });
  const noConsent = await sendWhatsappMessage(
    { to: "9876543210", kind: "template", consent: false },
    "u",
    d,
  );
  assert.equal(noConsent.code, "no_consent");
  assert.equal(d.calls.send.length, 0);

  const ok = await sendWhatsappMessage(
    { to: "+91 98765 43210", kind: "template", consent: true },
    "u",
    d,
  );
  assert.equal(ok.ok, true);
  assert.equal(d.calls.send[0].type, "template");
  assert.equal(d.calls.send[0].template.name, "hello_world");
  assert.equal(d.calls.send[0].template.language.code, "en_US");
  assert.equal(d.calls.insert[0].body, "[template: hello_world]");
  assert.equal(d.calls.insert[0].message_type, "template");
});

test("API failure returns the error and logs nothing", async () => {
  const d = deps({
    send: async () => ({ ok: false, error: "Recipient not in allowed list" }),
  });
  const r = await sendWhatsappMessage(
    { to: "9876543210", kind: "text", text: "hi" },
    "u",
    d,
  );
  assert.deepEqual(r, {
    ok: false,
    code: "send_failed",
    error: "Recipient not in allowed list",
  });
  assert.equal(d.calls.insert.length, 0);
});

test("a failed log after a successful send still reports ok with logged=false", async () => {
  const d = deps({
    insertOutbound: async () => {
      throw new Error("db down");
    },
  });
  const r = await sendWhatsappMessage(
    { to: "9876543210", kind: "text", text: "hi" },
    "u",
    d,
  );
  assert.equal(r.ok, true);
  assert.equal(r.logged, false);
});

test("groupConversations keeps the newest message per customer, newest conversation first", () => {
  const rows = [
    {
      id: 5,
      wa_id: "91A",
      direction: "inbound",
      body: "latest A",
      message_type: "text",
      status: "received",
      created_at: "2026-12-25T10:00:00Z",
    },
    {
      id: 4,
      wa_id: "91B",
      direction: "outbound",
      body: null,
      message_type: "template",
      status: "sent",
      created_at: "2026-12-25T09:00:00Z",
    },
    {
      id: 3,
      wa_id: "91A",
      direction: "outbound",
      body: "older A",
      message_type: "text",
      status: "read",
      created_at: "2026-12-25T08:00:00Z",
    },
  ];
  const out = groupConversations(rows);
  assert.deepEqual(
    out.map((c) => c.waId),
    ["91A", "91B"],
  );
  assert.equal(out[0].lastBody, "latest A");
  assert.equal(out[1].lastBody, "[template]");
  assert.deepEqual(groupConversations([]), []);
});

test("document inside the window renders, sends a document payload and logs it", async () => {
  const prepared = [];
  const d = deps({
    prepareDocument: async (doc) => {
      prepared.push(doc);
      return {
        ok: true,
        link: "https://files.example/a.pdf",
        filename: "Welcome.pdf",
      };
    },
  });
  const r = await sendWhatsappMessage(
    {
      to: "9876543210",
      kind: "document",
      document: { type: "welcome", id: 7 },
      caption: " Welcome aboard ",
    },
    "user-1",
    d,
  );
  assert.equal(r.ok, true);
  assert.deepEqual(prepared, [{ type: "welcome", id: 7 }]);
  assert.deepEqual(d.calls.send[0].document, {
    link: "https://files.example/a.pdf",
    filename: "Welcome.pdf",
    caption: "Welcome aboard",
  });
  assert.equal(d.calls.insert[0].message_type, "document");
  assert.equal(
    d.calls.insert[0].body,
    "[document: Welcome.pdf] Welcome aboard",
  );
});

test("document with a closed window never renders or sends", async () => {
  let rendered = 0;
  const d = deps({
    lastInboundAt: async () => hoursAgo(30),
    prepareDocument: async () => {
      rendered++;
      return { ok: true, link: "x", filename: "x.pdf" };
    },
  });
  const r = await sendWhatsappMessage(
    {
      to: "9876543210",
      kind: "document",
      document: { type: "invoice", id: 1 },
    },
    "user-1",
    d,
  );
  assert.equal(r.ok, false);
  assert.equal(r.code, "window_closed");
  assert.equal(rendered, 0);
  assert.equal(d.calls.send.length, 0);
});

test("document render failure and missing prepareDocument are refused", async () => {
  for (const prepareDocument of [
    async () => ({ ok: false, error: "Not found" }),
    undefined,
  ]) {
    const d = deps({ prepareDocument });
    const r = await sendWhatsappMessage(
      {
        to: "9876543210",
        kind: "document",
        document: { type: "invoice", id: 9 },
      },
      "user-1",
      d,
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, "document_failed");
    assert.equal(d.calls.send.length, 0);
  }
});

test("document caption over 500 characters is refused", async () => {
  const d = deps({
    prepareDocument: async () => ({ ok: true, link: "x", filename: "x.pdf" }),
  });
  const r = await sendWhatsappMessage(
    {
      to: "9876543210",
      kind: "document",
      document: { type: "invoice", id: 1 },
      caption: "a".repeat(501),
    },
    "user-1",
    d,
  );
  assert.equal(r.ok, false);
  assert.equal(r.code, "invalid_text");
});
