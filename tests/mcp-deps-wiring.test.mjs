// Wiring guard: every dependency a tool reaches for must exist on the real deps object.
// The contract tools shipped with `deps.read.getContract` never implemented, so every
// contract_void / contract_countersign preview threw and the client only saw "Tool failed".
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const toolsDir = new URL("../src/lib/mcp/tools/", import.meta.url);
const depsSource = {
  read: readFileSync(
    new URL("../src/lib/mcp/read-deps.ts", import.meta.url),
    "utf8",
  ),
  write: readFileSync(
    new URL("../src/lib/mcp/write-deps.ts", import.meta.url),
    "utf8",
  ),
};

test("every deps.read / deps.write call in a tool exists in the real deps", () => {
  const used = { read: new Set(), write: new Set() };
  for (const file of readdirSync(toolsDir)) {
    if (!file.endsWith(".js")) continue;
    const src = readFileSync(new URL(file, toolsDir), "utf8");
    for (const m of src.matchAll(/deps\.(read|write)\.([A-Za-z0-9_]+)/g))
      used[m[1]].add(m[2]);
  }
  assert.ok(used.read.size > 0 && used.write.size > 0);
  for (const kind of ["read", "write"])
    for (const name of used[kind])
      assert.match(
        depsSource[kind],
        new RegExp(`\\b${name}:`),
        `${kind}.${name} is called by a tool but not defined`,
      );
});
