import test from "node:test";
import assert from "node:assert/strict";

// Runs in its own process (node --test), so the module is first loaded here, with env set.
process.env.EMAIL_FROM_NAME = "Meteoric";
process.env.EMAIL_FROM_SUPPORT = "support@withmeteoric.com";
const { buildSendPayload, sendMail } = await import(
  "../src/lib/email/resend.ts"
);

const base = { to: ["someone@example.com"], subject: "Hello", html: "<p>hi</p>" };

test("default from and reply_to are set", () => {
  const payload = buildSendPayload(base);
  assert.equal(payload.from, "Meteoric <support@mail.withmeteoric.com>");
  assert.equal(payload.reply_to, "support@withmeteoric.com");
});

test("an allowed caller from is kept, reply_to is still forced to support", () => {
  for (const from of [
    "Meteoric <billing@mail.withmeteoric.com>",
    "Meteoric <contact@withmeteoric.com>",
    "admin@mail.withmeteoric.com",
  ]) {
    const payload = buildSendPayload({ ...base, from });
    assert.equal(payload.from, from);
    assert.equal(payload.reply_to, "support@withmeteoric.com");
  }
});

test("sendMail rejects an invalid from with a 400 before anything else", async () => {
  for (const from of [
    "Meteoric <hacker@example.com>",
    "ceo@withmeteoric.com",
    "contact@mail.withmeteoric.com.evil.com",
  ]) {
    await assert.rejects(
      () => sendMail({ ...base, from }),
      (err) => err.status === 400 && /Invalid from address/.test(err.message),
      `should reject ${from}`,
    );
  }
});
