// Contract signing: tokens, codes, signature input checks, certificate page.
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import {
  cleanName,
  decodeSignature,
  hashCode,
  isSignable,
  isToken,
  maskEmail,
  newCode,
  newToken,
  sha256,
} from "../src/lib/contracts/core.ts";
import { stampSignature } from "../src/lib/contracts/stamp.ts";

const png = await sharp({
  create: { width: 40, height: 20, channels: 4, background: "#000" },
})
  .png()
  .toBuffer();
const dataUrl = (buf, type = "png") =>
  `data:image/${type};base64,${buf.toString("base64")}`;

test("link tokens are long, unique and strictly shaped", () => {
  const a = newToken();
  assert.ok(isToken(a));
  assert.notEqual(a, newToken());
  for (const bad of ["", "abc", `${a}x`, a.slice(1), `${a.slice(0, 42)}/`])
    assert.equal(isToken(bad), false, bad);
});

test("codes are 6 digits and their hash is bound to one contract", () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^\d{6}$/);
  assert.notEqual(hashCode(1, "123456"), hashCode(2, "123456"));
});

test("signature input accepts only a small PNG data URL", () => {
  assert.deepEqual(decodeSignature(dataUrl(png)), png);
  assert.equal(decodeSignature(dataUrl(png, "svg+xml")), null);
  assert.equal(
    decodeSignature(dataUrl(Buffer.from("<svg onload=alert(1)>"))),
    null,
  );
  assert.equal(
    decodeSignature(dataUrl(Buffer.concat([png, Buffer.alloc(400_000)]))),
    null,
  );
  assert.equal(decodeSignature("https://example.com/sig.png"), null);
  assert.equal(decodeSignature(null), null);
});

test("name, signable state and email masking", () => {
  assert.equal(cleanName("  Riya   Sharma "), "Riya Sharma");
  assert.equal(cleanName("a"), null);
  assert.equal(cleanName("x".repeat(101)), null);
  const later = new Date(Date.now() + 1000).toISOString();
  const past = new Date(Date.now() - 1000).toISOString();
  assert.equal(isSignable({ status: "viewed", expires_at: later }), true);
  assert.equal(isSignable({ status: "viewed", expires_at: past }), false);
  for (const status of ["signed", "voided", "declined", "completed"]) {
    assert.equal(isSignable({ status, expires_at: later }), false, status);
  }
  assert.equal(maskEmail("riya@brightline.com"), "r***@brightline.com");
});

test("certificate is appended as one new page and survives non-Latin names", async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const original = await doc.save();
  const signed = await stampSignature(original, png, {
    title: "Agreement: Test",
    signerName: "रिया Sharma",
    signerEmail: "riya@example.com",
    signedAt: new Date(),
    ip: "203.0.113.5",
    userAgent: "test",
    documentSha256: sha256(original),
    consent: "I agree.",
    events: [
      { event: "sent to riya@example.com", at: new Date().toISOString() },
    ],
  });
  assert.equal((await PDFDocument.load(signed)).getPageCount(), 2);
});
