import { test } from "node:test";
import assert from "node:assert/strict";
import customRoute from "next/dist/lib/build-custom-route.js";
import prepareDestination from "next/dist/shared/lib/router/utils/prepare-destination.js";
import nextConfig from "../next.config.mjs";

const { buildCustomRoute } = customRoute;
const { matchHas } = prepareDestination;

// Returns the first redirect rule that matches the URL. The path regex is
// built by Next.js itself (buildCustomRoute), so matching follows the router.
async function redirectFor(url, host = "withmeteoric.com") {
  const { pathname, searchParams } = new URL(url, `https://${host}`);
  const query = Object.fromEntries(searchParams);
  const req = { headers: { host } };
  for (const rule of await nextConfig.redirects()) {
    const { regex } = buildCustomRoute("redirect", rule, ["/_next"]);
    if (!new RegExp(regex).test(pathname)) continue;
    if (!matchHas(req, query, rule.has, rule.missing)) continue;
    return rule;
  }
  return null;
}

test("?q= redirect does not touch lead search API routes", async () => {
  assert.equal(await redirectFor("/api/admin/lead-search/cities?q=x"), null);
  assert.equal(
    await redirectFor("/api/admin/lead-search/categories?q=x"),
    null,
  );
});

test("?q= redirect still applies to non-API pages", async () => {
  const rule = await redirectFor("/blog/x?q=y");
  assert.equal(rule?.destination, "/");
  assert.equal(rule?.permanent, true);
});

test("?q= redirect on the home page is unchanged", async () => {
  const rule = await redirectFor("/?q=y");
  assert.equal(rule?.destination, "/");
  assert.equal(rule?.permanent, true);
});

test("API routes without ?q= are not redirected", async () => {
  assert.equal(await redirectFor("/api/admin/lead-search/usage"), null);
});

test("the old case studies page goes to Work", async () => {
  const rule = await redirectFor("/case-studies");
  assert.equal(rule?.destination, "/work");
  assert.equal(rule?.permanent, true);
});
