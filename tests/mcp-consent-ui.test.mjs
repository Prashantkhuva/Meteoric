import test from "node:test";
import assert from "node:assert/strict";
import {
  pendingLabel,
  buttonsDisabled,
  shouldSubmit,
  nextPending,
} from "../src/lib/mcp/consent-ui.js";

test("labels are exact", () => {
  assert.equal(pendingLabel("approve"), "Approving…");
  assert.equal(pendingLabel("deny"), "Denying…");
});

test("pressing approve disables both buttons", () => {
  const s = nextPending(null, { type: "press", action: "approve" });
  assert.equal(s, "approve");
  assert.equal(buttonsDisabled(s), true);
});

test("pressing deny disables both buttons", () => {
  const s = nextPending(null, { type: "press", action: "deny" });
  assert.equal(s, "deny");
  assert.equal(buttonsDisabled(s), true);
});

test("idle: buttons enabled, submit allowed", () => {
  assert.equal(buttonsDisabled(null), false);
  assert.equal(shouldSubmit(null), true);
});

test("second submit while pending is refused and keeps first action", () => {
  assert.equal(shouldSubmit("approve"), false);
  assert.equal(shouldSubmit("deny"), false);
  assert.equal(
    nextPending("approve", { type: "press", action: "deny" }),
    "approve",
  );
});

test("after error the state returns to idle", () => {
  const s = nextPending("approve", { type: "error" });
  assert.equal(s, null);
  assert.equal(buttonsDisabled(s), false);
  assert.equal(shouldSubmit(s), true);
});
