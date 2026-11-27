import test from "node:test";
import assert from "node:assert/strict";
import { checkCronAuth } from "../src/lib/cron-auth.ts";

test("missing CRON_SECRET fails closed even with no/any header", () => {
  assert.equal(checkCronAuth(null, undefined).status, 503);
  assert.equal(checkCronAuth("Bearer undefined", undefined).status, 503);
  assert.equal(checkCronAuth("Bearer ", "").status, 503);
  assert.equal(checkCronAuth("Bearer  ", "   ").status, 503);
});
test("wrong or missing header -> 401", () => {
  assert.equal(checkCronAuth(null, "s3cret").status, 401);
  assert.equal(checkCronAuth("Bearer nope", "s3cret").status, 401);
  assert.equal(checkCronAuth("s3cret", "s3cret").status, 401);
  assert.equal(checkCronAuth("Bearer s3cret extra", "s3cret").status, 401);
});
test("correct header passes", () => {
  assert.deepEqual(checkCronAuth("Bearer s3cret", "s3cret"), { ok: true });
});
