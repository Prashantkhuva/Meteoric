// Link tokens are case sensitive: the lowercase redirect must never touch them.
import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import { register } from "node:module";

register("./fixtures/next-server-hook.mjs", import.meta.url);
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
const { proxy } = await import("../proxy.js");

const hit = (path) =>
  proxy(
    new NextRequest(`https://withmeteoric.com${path}`, {
      headers: { host: "withmeteoric.com" },
    }),
  );

test("token routes keep their case", async () => {
  for (const path of [
    "/sign/AbC_dEf",
    "/sign/AbC_dEf/document",
    "/share/invoice/AbC",
    "/preview/invoice/1?token=AbC",
  ]) {
    const res = await hit(path);
    assert.equal(res.headers.get("location"), null, path);
  }
});

test("ordinary pages are still lowercased", async () => {
  const res = await hit("/Services");
  assert.equal(res.status, 301);
  assert.equal(
    res.headers.get("location"),
    "https://withmeteoric.com/services",
  );
});
