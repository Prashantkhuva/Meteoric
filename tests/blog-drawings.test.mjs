import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("every article has a drawing that exists", () => {
  const source = read("../src/data/blog-summary.ts");
  const drawn = new Map(
    [...source.matchAll(/"([a-z0-9-]+)":\s*"([a-z]+)"/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );
  const symbols = new Set(
    [
      ...read("../public/images/blog/drawings-1.svg").matchAll(
        /<symbol id="([a-z]+)"/g,
      ),
    ].map((m) => m[1]),
  );
  const slugs = [
    ...read("../src/data/blog-images.js").matchAll(/^\s+"([a-z0-9-]+)":/gm),
  ].map((m) => m[1]);
  assert.equal(slugs.length, 33);
  for (const slug of slugs)
    assert.ok(symbols.has(drawn.get(slug)), `no drawing for ${slug}`);
});
