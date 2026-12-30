import { test } from "node:test";
import assert from "node:assert/strict";
import { mapReviewRow } from "../src/data/testimonials.ts";

const row = { name: "A", rating: 5, content: '"Great work."' };

test("one pair of quote marks typed by the client is not shown twice", () => {
  assert.equal(mapReviewRow(row).quote, "Great work.");
});

test("quote marks inside the text stay", () => {
  for (const content of ['They said "yes" and did it.', '"Yes" and "no".'])
    assert.equal(mapReviewRow({ ...row, content }).quote, content);
});
