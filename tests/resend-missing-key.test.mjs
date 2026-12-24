import test from "node:test";
import assert from "node:assert/strict";

// Runs in its own process (node --test), so the module is first loaded here, with the key unset.
delete process.env.RESEND_API_KEY;
process.env.EMAIL_FROM_NAME = "Meteoric";
process.env.EMAIL_FROM_SUPPORT = "support@withmeteoric.com";
const { sendMail } = await import("../src/lib/email/resend.ts");

test("missing RESEND_API_KEY: module loads, nothing is sent, caller gets an error result", async () => {
  const warnings = [];
  const original = console.log;
  console.log = (...args) => warnings.push(args.join(" "));
  try {
    const res = await sendMail({
      from: "Meteoric <contact@mail.withmeteoric.com>",
      to: ["customer-private@example.invalid"],
      subject: "Private subject line",
      html: "<p>private body</p>",
    });
    assert.equal(res.data, null);
    assert.equal(res.error.name, "missing_api_key");
  } finally {
    console.log = original;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /email skipped: RESEND_API_KEY is not set/);
  // The log line must not contain recipient, subject or body.
  assert.doesNotMatch(
    warnings[0],
    /customer-private|Private subject|private body/,
  );
});
