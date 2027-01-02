import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The policy is written out in two files, three times. Google's list for Analytics without ads:
// https://developers.google.com/tag-platform/security/guides/csp#google_analytics
const policies = ["proxy.js", "next.config.mjs"].flatMap((file) =>
  readFileSync(new URL(`../${file}`, import.meta.url), "utf8").match(
    /connect-src [^;"]*/g,
  ),
);

test("every copy of the policy lets Google Analytics send its data", () => {
  assert.equal(policies.length, 3);
  for (const policy of policies) {
    const sources = policy.split(" ");
    for (const source of [
      "https://www.googletagmanager.com",
      "https://*.google-analytics.com",
      "https://*.google.com",
    ])
      assert.ok(sources.includes(source), `${source} missing`);
    assert.equal(policy, policies[0]);
  }
});
