import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { blogPosts } from "../src/data/blog-posts.ts";
import { postDrawing } from "../src/data/blog-summary.ts";
import { slugToOg } from "../src/data/blog-og.js";

const file = (path) => new URL(`../public${path}`, import.meta.url);

test("every article's drawing exists", () => {
  const drawings = readFileSync(file("/images/blog/drawings-1.svg"), "utf8");
  for (const { slug } of blogPosts)
    assert.ok(drawings.includes(`<symbol id="${postDrawing(slug)}"`), slug);
});

test("every article has a share image (run scripts/generate-og.mjs)", () => {
  assert.ok(existsSync(file("/og-meteoric.jpg")));
  for (const { slug } of blogPosts)
    assert.ok(slugToOg[slug] && existsSync(file(slugToOg[slug])), slug);
});
