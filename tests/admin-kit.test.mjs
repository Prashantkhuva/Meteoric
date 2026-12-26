import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dir = "app/admin/components/";
const read = (n) => readFileSync(`${dir}${n}.tsx`, "utf8");

for (const n of ["Card", "Button", "PageHeader", "EmptyState", "Skeleton", "Modal", "Sheet", "DataTable"]) {
  test(`${n} exports a named component`, () => {
    assert.match(read(n), new RegExp(`export function ${n}\\b`));
  });
}

test("Modal and Sheet trap focus, close on Escape, expose dialog role", () => {
  for (const n of ["Modal", "Sheet"]) {
    const s = read(n);
    assert.match(s, /useFocusTrap/, n);
    assert.match(s, /"Escape"/, n);
    assert.match(s, /role="dialog"/, n);
    assert.match(s, /aria-modal="true"/, n);
  }
});

test("Modal scrolls inside the viewport", () => {
  assert.match(read("Modal"), /max-h-\[90dvh\]/);
  assert.match(read("Modal"), /overflow-y-auto/);
});

test("Sheet is full width on small screens", () => {
  assert.match(read("Sheet"), /w-full/);
  assert.match(read("Sheet"), /sm:max-w-\[520px\]/);
});

test("DataTable truncates cells, scrolls horizontally, handles empty rows", () => {
  const s = read("DataTable");
  assert.match(s, /truncate/);
  assert.match(s, /overflow-x-auto/);
  assert.match(s, /rows\.length === 0/);
});

test("Button supports the four variants and loading", () => {
  const s = read("Button");
  for (const v of ["primary", "secondary", "ghost", "danger"]) assert.match(s, new RegExp(v));
  assert.match(s, /loading/);
  assert.match(s, /disabled=\{/);
});

test("kit files use tokens only (no legacy dark classes)", () => {
  const legacy = /#[0-9a-f]{6}|text-white|border-white|bg-black|bg-white\//i;
  for (const n of ["Card", "Button", "PageHeader", "EmptyState", "Skeleton", "Modal", "Sheet", "DataTable"]) {
    assert.doesNotMatch(read(n), legacy, n);
  }
});
