import { test } from "node:test";
import assert from "node:assert/strict";
import {
  consentDecision,
  isValidAuthorizationId,
  isSafeClientRedirect,
} from "../src/lib/mcp/consent.js";

test("consentDecision allows only the exact superadmin role", () => {
  assert.equal(consentDecision({ role: "superadmin" }), "allow");
  for (const role of ["admin", "speaker", null, undefined, "Superadmin", "superadmin ", ""]) {
    assert.equal(consentDecision({ role }), "deny", String(role));
  }
  assert.equal(consentDecision({}), "deny");
  assert.equal(consentDecision(undefined), "deny");
});

test("isValidAuthorizationId accepts plain ids and rejects anything else", () => {
  assert.equal(isValidAuthorizationId("abc123"), true);
  assert.equal(isValidAuthorizationId("2f6c1a0e-8b1d-4c1e-9a7b-0d3f5e6a7b8c"), true);
  for (const bad of [undefined, null, "", 42, ["abc"], "a".repeat(129), "../user", "a/b", "a?b", "a b", "a%2Fb"]) {
    assert.equal(isValidAuthorizationId(bad), false, String(bad));
  }
});

test("isSafeClientRedirect accepts only absolute http(s) URLs", () => {
  assert.equal(isSafeClientRedirect("https://claude.ai/api/mcp/auth_callback?code=x&state=y"), true);
  assert.equal(isSafeClientRedirect("http://localhost:33418/callback?code=x"), true);
  for (const bad of [undefined, null, "", "/admin", "javascript:alert(1)", "data:text/html,x", "not a url"]) {
    assert.equal(isSafeClientRedirect(bad), false, String(bad));
  }
});
