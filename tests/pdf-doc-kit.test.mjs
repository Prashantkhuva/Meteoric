// Document PDF helpers: placeholder text, client lines, money and dates.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);
const { filled, clientLines, money, dmy } =
  await import("../src/lib/pdf/doc-utils.ts");

test("filled drops placeholder text", () => {
  for (const v of [
    "none",
    " None ",
    "NA",
    "n/a",
    "-",
    "---",
    "",
    null,
    undefined,
  ])
    assert.equal(filled(v), null, String(v));
  assert.equal(filled("  Pay within 7 days "), "Pay within 7 days");
});

test("clientLines hides a company equal to the name", () => {
  assert.deepEqual(
    clientLines({ name: "Hotel Lee", company: "Hotel Lee", email: "a@b.c" }),
    ["Hotel Lee", null, "Email: a@b.c"],
  );
  assert.deepEqual(clientLines({ name: "Ana", company: "Acme" }), [
    "Ana",
    "Acme",
    undefined,
  ]);
  assert.equal(clientLines(null)[0], "—");
});

test("money and dates", () => {
  assert.equal(money(100000, "INR"), "₹1,00,000.00");
  assert.equal(money(1234.5, "USD"), "$1,234.50");
  assert.equal(dmy("2026-12-07"), "07/12/2026");
  assert.equal(dmy("not a date"), "");
});
