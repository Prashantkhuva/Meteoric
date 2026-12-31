import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COUNTRY_CODES, joinPhone, splitPhone } from "../src/lib/phone.ts";

test("stored numbers split into code and number", () => {
  for (const [raw, code, number] of [
    ["+91 9876543210", "+91", "9876543210"],
    ["9876543210", "+91", "9876543210"],
    ["09876543210", "+91", "9876543210"],
    ["+971 50 123 4567", "+971", "501234567"],
    ["0044 7911 123456", "+44", "7911123456"],
    ["+998 90 123 4567", "", "+998 90 123 4567"],
    ["12345", "", "12345"],
  ])
    assert.deepEqual(splitPhone(raw), { code, number }, raw);
});

test("code and number join into one stored value", () => {
  for (const [code, number, want] of [
    ["+91", "98765 43210", "+91 9876543210"],
    ["+91", "919876543210", "+91 9876543210"],
    ["+44", "07911 123456", "+44 7911123456"],
    ["+39", "06 1234 5678", "+39 0612345678"],
    ["+91", "+1 555 123 4567", "+1 555 123 4567"],
    ["", "+998 90 123 4567", "+998 90 123 4567"],
    ["+91", "  ", ""],
  ])
    assert.equal(joinPhone(code, number), want);
});

test("the app offers the same countries", () => {
  const dart = readFileSync("mobile/lib/core/phone.dart", "utf8");
  const app = [...dart.matchAll(/\('(\+\d+)',\s*'([^']+)'\)/g)].map((m) => ({
    code: m[1],
    name: m[2],
  }));
  assert.deepEqual(app, COUNTRY_CODES);
});
