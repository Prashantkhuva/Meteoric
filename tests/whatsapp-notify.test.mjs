import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);
const { notifyWhatsapp, plainText } =
  await import("../src/lib/whatsapp/notify-core.ts");

const NOW = new Date("2026-12-26T12:00:00Z");
const hoursAgo = (h) => new Date(NOW.getTime() - h * 3600e3).toISOString();

function deps(over = {}) {
  const calls = { send: [], insert: [], render: [], store: [] };
  return {
    calls,
    enabled: true,
    lastInboundAt: async () => hoursAgo(2),
    insertOutbound: async (row) => void calls.insert.push(row),
    send: async (payload) => {
      calls.send.push(payload);
      return { ok: true, waMessageId: `wamid.${calls.send.length}` };
    },
    now: () => NOW,
    template: { name: "hello_world", language: "en_US" },
    render: async (type, id) => {
      calls.render.push([type, id]);
      return { ok: true, link: "https://f/a.pdf", filename: `${type}.pdf` };
    },
    store: async (content, filename) => {
      calls.store.push(filename);
      return { ok: true, link: "https://f/b", filename };
    },
    ...over,
  };
}

test("invoice document goes out with its caption and is logged without a user", async () => {
  const d = deps();
  const r = await notifyWhatsapp(
    "98765 43210",
    [{ kind: "document", type: "invoice", id: 4, caption: "Invoice INV-1" }],
    d,
  );
  assert.deepEqual(r, { sent: 1 });
  assert.deepEqual(d.calls.render, [["invoice", 4]]);
  assert.equal(d.calls.send[0].type, "document");
  assert.equal(d.calls.send[0].document.caption, "Invoice INV-1");
  assert.equal(d.calls.insert[0].sent_by, null);
});

test("message only sends one text; message plus files sends text then each file", async () => {
  const d = deps();
  await notifyWhatsapp("9876543210", [{ kind: "text", text: "hello" }], d);
  assert.equal(d.calls.send.length, 1);
  assert.equal(d.calls.send[0].type, "text");
  const d2 = deps();
  const r = await notifyWhatsapp(
    "9876543210",
    [
      { kind: "text", text: "hello" },
      { kind: "file", filename: "a.pdf", content: Buffer.from("x") },
    ],
    d2,
  );
  assert.equal(r.sent, 2);
  assert.deepEqual(d2.calls.store, ["a.pdf"]);
  assert.equal(d2.calls.send[1].type, "document");
});

test("skips quietly: disabled, no phone, closed window, render failure", async () => {
  const cases = [
    [deps({ enabled: false }), "9876543210", "disabled"],
    [deps(), null, "no_phone"],
    [
      deps({ lastInboundAt: async () => hoursAgo(30) }),
      "9876543210",
      "window_closed",
    ],
    [
      deps({ render: async () => ({ ok: false, error: "Not found" }) }),
      "9876543210",
      "document_failed",
    ],
  ];
  for (const [d, phone, why] of cases) {
    const r = await notifyWhatsapp(
      phone,
      [{ kind: "document", type: "invoice", id: 1 }],
      d,
    );
    assert.deepEqual(r, { sent: 0, skipped: why });
    assert.equal(d.calls.send.length, 0);
  }
});

test("a thrown error never escapes", async () => {
  const d = deps({
    lastInboundAt: async () => {
      throw new Error("db down");
    },
  });
  const r = await notifyWhatsapp(
    "9876543210",
    [{ kind: "text", text: "x" }],
    d,
  );
  assert.deepEqual(r, { sent: 0, skipped: "error" });
});

test("plainText strips tags, decodes entities and caps length", () => {
  assert.equal(
    plainText("<p>Hi &amp; bye</p><p>Line<br>two</p><script>x()</script>"),
    "Hi & bye\nLine\ntwo",
  );
  const long = plainText("a".repeat(2000));
  assert.equal(long.length, 1000);
  assert.ok(long.endsWith("…"));
});

test("mimeFor picks a content type from the extension", async () => {
  const { mimeFor } = await import("../src/lib/whatsapp/documents.ts");
  assert.equal(mimeFor("a.PDF"), "application/pdf");
  assert.equal(mimeFor("x.png"), "image/png");
  assert.equal(mimeFor("noext"), "application/octet-stream");
});
