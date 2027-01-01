import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// Every admin UI source file must be on the light theme. actions.ts holds an invite email template (not admin UI).
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );
const MIGRATED = walk("app/admin").filter(
  (f) => /\.(tsx|jsx)$/.test(f) || /layout|admin-shell/.test(f),
);

const LEGACY =
  /#EAEFFF|#0a0a0a|#121212|#0c0c0c|#070707|#151515|text-white|bg-white\/|border-white|ring-white|divide-white|text-black|(?:text|bg|border)-(?:emerald|red|sky|amber|blue|yellow|orange)-\d{3}/i;

const TOKENS = [
  "background",
  "card",
  "card-raised",
  "overlay",
  "border",
  "border-soft",
  "border-faint",
  "text",
  "text-muted",
  "text-faint",
  "accent",
  "accent-soft",
  "tint",
  "navy-deep",
  "on-accent",
  "emerald",
  "amber",
  "red",
  "sky",
  "violet",
  "star-gold",
  "input-fill",
  "pressed-fill",
  "overlay-scrim",
  "shimmer-base",
  "shimmer-highlight",
  "success-tint",
  "error-tint",
  "info-tint",
  "amber-tint",
  "sky-tint",
  "violet-tint",
  "r-sm",
  "r-md",
  "r-lg",
  "r-xl",
  "r-sheet",
  "shadow-card",
  "shadow-float",
];

for (const file of MIGRATED) {
  test(`no legacy dark classes in ${file}`, () => {
    const src = readFileSync(file, "utf8");
    const hits = src
      .split("\n")
      .flatMap((line, i) =>
        LEGACY.test(line) ? [`${i + 1}: ${line.trim()}`] : [],
      );
    assert.deepEqual(hits, []);
  });
}

test("index.css defines scoped --a-* admin tokens", () => {
  const css = readFileSync("src/index.css", "utf8");
  assert.match(css, /\[data-admin\]/);
  for (const t of TOKENS)
    assert.ok(css.includes(`--a-${t}:`), `missing --a-${t}`);
  assert.match(css, /@theme inline/);
});

test("layout scopes tokens with data-admin and uses the website font", () => {
  const src = readFileSync("app/admin/layout.tsx", "utf8");
  assert.match(src, /data-admin/);
  assert.match(src, /font-a-body/);
  assert.match(
    readFileSync("src/index.css", "utf8"),
    /--font-a-body: var\(--font-bricolage\)/,
  );
});

// Raw status colors fail 4.5:1 as text on white (emerald 3.0, amber 3.1, red 4.0, sky 4.2); text must use the *-text variants.
test("status text uses AA-safe *-text tokens", () => {
  const RAW = /\btext-a-(?:emerald|amber|red|sky)\b(?!-)/;
  const hits = MIGRATED.flatMap((f) =>
    readFileSync(f, "utf8")
      .split("\n")
      .flatMap((line, i) => (RAW.test(line) ? [`${f}:${i + 1}`] : [])),
  );
  assert.deepEqual(hits, []);
  const css = readFileSync("src/index.css", "utf8");
  for (const n of ["emerald", "amber", "red", "sky"])
    assert.match(css, new RegExp(`--color-a-${n}-text:`));
});
