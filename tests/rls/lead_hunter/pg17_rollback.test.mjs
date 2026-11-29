import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { pg17Available, startPg17 } from "./pg17.mjs";

const SQL = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
];
const available = await pg17Available();
const opts = {
  skip: available
    ? false
    : "embedded-postgres/pg not installed (npm i --no-save embedded-postgres@17.12.0-beta.19 pg)",
};
let s;
before(async () => {
  if (available) s = await startPg17();
}, opts);
after(async () => {
  if (s) await s.stop();
});

const count = async (sql) => (await s.owner.query(sql)).rows[0].c;

test("the owner is a real non-superuser on PostgreSQL 17", opts, () => {
  assert.match(s.info.v, /^PostgreSQL 17\./);
  assert.equal(s.info.su, false, "owner is not a superuser");
  assert.deepEqual(
    s.failedMigrations,
    [],
    "repo migrations apply for this owner",
  );
});

test(
  "rollback_works_for_a_non_superuser_owner_and_files_apply_again",
  opts,
  async () => {
    await s.apply(SQL);
    await s.owner.query(
      `insert into public.prospects(source, business_name, phone) values ('manual','x','9876500001')`,
    );
    assert.equal(
      await count(
        `select count(*)::int c from pg_roles where rolname = 'lead_hunter_worker'`,
      ),
      1,
    );

    await s.apply(["rollback.sql"]);
    for (const t of [
      "prospects",
      "prospect_activities",
      "search_jobs",
      "campaigns",
      "do_not_contact",
    ]) {
      assert.equal(
        await count(`select (to_regclass('public.${t}') is not null)::int c`),
        0,
        `${t} dropped`,
      );
    }
    assert.equal(
      await count(
        `select count(*)::int c from pg_proc where pronamespace = 'public'::regnamespace and proname like 'lh\\_%'`,
      ),
      0,
    );
    assert.equal(
      await count(
        `select count(*)::int c from pg_roles where rolname = 'lead_hunter_worker'`,
      ),
      0,
      "worker role dropped",
    );
    assert.equal(
      await count(`select (to_regclass('public.leads') is not null)::int c`),
      1,
      "old tables untouched",
    );

    await s.apply(["rollback.sql"]); // second run is clean
    await s.apply(SQL); // and the files apply again
    assert.equal(
      await count(
        `select count(*)::int c from pg_roles where rolname = 'lead_hunter_worker'`,
      ),
      1,
    );
    await s.owner.query(
      `insert into public.prospects(source, business_name, phone) values ('manual','y','9876500002')`,
    );
    assert.equal(
      await count(`select count(*)::int c from public.prospects`),
      1,
    );
  },
);

test("rollback_still_refuses_when_do_not_contact_has_rows", opts, async () => {
  await s.owner.query(
    `insert into public.do_not_contact(value_type, value) values ('phone', '9876500003')`,
  );
  await assert.rejects(s.apply(["rollback.sql"]), /refusing to drop/);
  assert.equal(
    await count(`select count(*)::int c from public.do_not_contact`),
    1,
  );
});
