import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../workers/app-download/index.js";

const MANIFEST = {
  version: "1.2.3",
  build: 9,
  url: "https://files.example/app.apk",
  notes: "Faster <script>alert(1)</script>",
};

async function get(path, manifest) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) =>
    String(url).endsWith("latest.json")
      ? manifest
        ? Response.json(manifest)
        : new Response("", { status: 500 })
      : new Response("apk-bytes", { headers: { "Content-Length": "9" } });
  try {
    return await worker.fetch(new Request(`https://app.example${path}`), {
      SUPABASE_URL: "https://db.example",
    });
  } finally {
    globalThis.fetch = real;
  }
}

test("the page shows the version and escapes the release notes", async () => {
  const res = await get("/", MANIFEST);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /Version 1\.2\.3/);
  assert.match(html, /href="\/download"/);
  assert.match(html, /Faster &lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test("/download serves the APK as a named attachment", async () => {
  const res = await get("/download", MANIFEST);
  assert.equal(
    res.headers.get("Content-Type"),
    "application/vnd.android.package-archive",
  );
  assert.match(
    res.headers.get("Content-Disposition"),
    /Meteoric Admin 1\.2\.3\.apk/,
  );
  assert.equal(await res.text(), "apk-bytes");
});

test("a missing release keeps its error status and offers a retry", async () => {
  for (const [manifest, status] of [
    [null, 502],
    [{ version: "1" }, 404],
  ]) {
    const res = await get("/", manifest);
    assert.equal(res.status, status);
    assert.match(await res.text(), /Try again/);
  }
});
