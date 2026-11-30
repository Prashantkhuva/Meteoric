import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

// Every migration in supabase/migrations/, Lead Hunter copies included, must run on an empty database without error.
let h;
before(async () => {
  h = await setup([], { includeLhMigrations: true });
});

const count = async (sql) => (await h.db.query(sql)).rows[0].c;

test("fresh database runs every migration without failure", () => {
  assert.deepEqual(h.failedMigrations, []);
});

test("fresh database has the seeded legacy prospects and activities", async () => {
  assert.equal(await count(`select count(*)::int c from public.prospects`), 6);
  assert.equal(
    await count(`select count(*)::int c from public.prospect_activities`),
    6,
  );
});

test("fresh database has an empty do_not_contact list", async () => {
  assert.equal(
    await count(`select count(*)::int c from public.do_not_contact`),
    0,
  );
});

test("fresh database defines the 16 lh_ functions", async () => {
  assert.equal(
    await count(
      `select count(*)::int c from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname like 'lh\\_%'`,
    ),
    16,
  );
});
