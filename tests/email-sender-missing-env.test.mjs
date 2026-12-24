import test from "node:test";
import assert from "node:assert/strict";

// Runs in its own process (node --test): the module must refuse to load without env.
delete process.env.EMAIL_FROM_NAME;
delete process.env.EMAIL_FROM_SUPPORT;

test("missing EMAIL_FROM_NAME throws at module load", async () => {
  await assert.rejects(
    () => import("../src/lib/email/resend.ts"),
    (err) => /EMAIL_FROM_NAME/.test(err.message),
  );
});

test("missing EMAIL_FROM_SUPPORT throws at module load", async () => {
  process.env.EMAIL_FROM_NAME = "Meteoric";
  delete process.env.EMAIL_FROM_SUPPORT;
  // Cache-busting query so the second load is a fresh module instance.
  await assert.rejects(
    () => import("../src/lib/email/resend.ts?missing=support"),
    (err) => /EMAIL_FROM_SUPPORT/.test(err.message),
  );
});
