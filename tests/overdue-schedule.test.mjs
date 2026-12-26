import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("overdue cron reads invoices with the service role, not the anon client", () => {
  const route = read("app/api/cron/check-overdue/route.ts");
  assert.match(route, /createServiceClient\(\)/);
  assert.doesNotMatch(route, /supabase\/server/);
});

test("every cron schedule in the worker has a job, and overdue runs once a day", () => {
  const toml = read("workers/follow-up-cron/wrangler.toml");
  const worker = read("workers/follow-up-cron/index.js");
  const crons = [
    ...toml.match(/crons\s*=\s*\[([^\]]*)\]/)[1].matchAll(/"([^"]+)"/g),
  ].map((m) => m[1]);
  assert.ok(crons.length >= 2);
  for (const c of crons)
    assert.ok(worker.includes(`"${c}":`), `no job for cron "${c}"`);
  assert.match(worker, /"30 3 \* \* \*": "check-overdue"/);
  assert.match(worker, /"\*\/5 \* \* \* \*": "check-follow-ups"/);
});
