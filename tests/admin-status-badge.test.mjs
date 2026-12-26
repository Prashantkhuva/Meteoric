import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("app/admin/components/StatusBadge.tsx", "utf8");

const KEYS = [
  "inquiry", "discovery", "proposal", "in_progress", "completed", "lost", "onboarding", "active",
  "at_risk", "inactive", "churned", "draft", "sent", "viewed", "accepted", "rejected", "partial",
  "paid", "overdue", "cancelled", "planning", "review", "on_hold", "pending", "approved",
];

test("every status key still has a badge style", () => {
  for (const k of KEYS) assert.match(src, new RegExp(`\\b${k}\\b\\s*:`), `missing ${k}`);
});

test("unknown status falls back to neutral, not inquiry", () => {
  assert.match(src, /\|\|\s*TONES\.neutral/);
  assert.doesNotMatch(src, /\|\|\s*colors\.inquiry/);
});

test("legacy status aliases kept", () => {
  for (const k of ["new", "contacted", "qualified", "won"]) assert.match(src, new RegExp(`${k}:`));
});
