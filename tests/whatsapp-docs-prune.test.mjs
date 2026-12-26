import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);

const { pruneWhatsappDocs } = await import("../src/lib/whatsapp/documents.ts");

// A fake bucket: folder name -> files [{ name, created_at }]. Records every remove() call.
function fakeDb(folders, { failList = false } = {}) {
  const removed = [];
  const bucket = {
    async list(path) {
      if (failList) throw new Error("boom");
      if (path === "")
        return {
          data: [
            ...Object.keys(folders).map((name) => ({ name, id: null })),
            { name: "loose.pdf", id: "x" },
          ],
        };
      return { data: folders[path] ?? [] };
    },
    async remove(paths) {
      removed.push(...paths);
      return { error: null };
    },
  };
  return { db: { storage: { from: () => bucket } }, removed };
}

const NOW = Date.parse("2026-12-26T12:00:00Z");
const f = (name, created_at = "2026-12-01T00:00:00Z") => ({ name, created_at });

test("old day folders are deleted whole; today and the cutoff day are kept", async () => {
  const { db, removed } = fakeDb({
    "2026-12-24": [f("a.pdf"), f("b.pdf")],
    "2026-12-25": [f("c.pdf")],
    "2026-12-26": [f("d.pdf")],
  });
  const n = await pruneWhatsappDocs(db, NOW);
  assert.equal(n, 2);
  assert.deepEqual(removed, ["2026-12-24/a.pdf", "2026-12-24/b.pdf"]);
});

test("legacy owner folders are cleaned file by file by age", async () => {
  const { db, removed } = fakeDb({
    "user-1": [
      f("old.pdf", "2026-12-20T00:00:00Z"),
      f("new.pdf", "2026-12-26T11:00:00Z"),
    ],
  });
  assert.equal(await pruneWhatsappDocs(db, NOW), 1);
  assert.deepEqual(removed, ["user-1/old.pdf"]);
});

test("a storage failure never throws and removes nothing", async () => {
  const { db, removed } = fakeDb(
    { "2026-12-01": [f("a.pdf")] },
    { failList: true },
  );
  assert.equal(await pruneWhatsappDocs(db, NOW), 0);
  assert.equal(removed.length, 0);
});
