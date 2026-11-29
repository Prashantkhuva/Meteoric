import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const SQL = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
  "05_harden_public_function_execute.sql",
];
const SEED = "seed/legacy_contacted_prospects.sql";
const NEW_TABLES = [
  "campaigns",
  "search_jobs",
  "prospects",
  "prospect_activities",
  "do_not_contact",
];
const ROLLBACK = "rollback.sql";

// Everything about the given tables that a Phase 1 file could change: columns, constraints, indexes, policies,
// table grants and triggers. Function privileges are covered by public_function_hardening.test.mjs.
async function tableSnapshot(h, tables) {
  const one = async (sql) => (await h.db.query(sql, [tables])).rows;
  return {
    columns:
      await one(`select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns
      where table_schema = 'public' and table_name = any($1) order by 1, ordinal_position`),
    constraints:
      await one(`select conrelid::regclass::text as t, conname, pg_get_constraintdef(oid) as def from pg_constraint
      where conrelid::regclass::text = any($1) order by 1, 2`),
    indexes: await one(
      `select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = any($1) order by 1, 2`,
    ),
    policies: await one(
      `select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname = 'public' and tablename = any($1) order by 1, 2`,
    ),
    grants: await one(
      `select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name = any($1) order by 1, 2, 3`,
    ),
    triggers: await one(
      `select tgrelid::regclass::text as t, tgname from pg_trigger where not tgisinternal and tgrelid::regclass::text = any($1) order by 1, 2`,
    ),
    rls: await one(
      `select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = any($1) order by 1`,
    ),
  };
}
const publicTables = async (h) =>
  (
    await h.db.query(
      `select tablename from pg_tables where schemaname = 'public' order by 1`,
    )
  ).rows.map((r) => r.tablename);

test("old_tables_unchanged", async () => {
  const h = await setup([]);
  const old = await publicTables(h);
  assert.ok(old.length >= 10, "existing tables found");
  const before = await tableSnapshot(h, old);
  await h.apply([...SQL, SEED]);
  const after = await tableSnapshot(h, old);
  assert.deepEqual(after, before);
  const now = await publicTables(h);
  assert.deepEqual(
    now.filter((t) => !old.includes(t)).sort(),
    [...NEW_TABLES].sort(),
    "exactly the five new tables were added",
  );
});

test("no_send_machinery", async () => {
  const h = await setup([...SQL]);
  const cols = (
    await h.db.query(
      `select table_name, column_name from information_schema.columns where table_schema = 'public' and table_name = any($1)`,
      [NEW_TABLES],
    )
  ).rows;
  const sendish =
    /(^|_)(send|sent|queue|queued|schedule|scheduled|send_at|outbox|template_body|message_body|whatsapp_status)(_|$)/;
  assert.deepEqual(
    cols.filter((c) => sendish.test(c.column_name)),
    [],
  );
  const draftish = cols
    .filter((c) => /draft|message|template|body/.test(c.column_name))
    .map((c) => `${c.table_name}.${c.column_name}`);
  assert.deepEqual(draftish.sort(), [
    "prospects.draft_en",
    "prospects.draft_updated_at",
  ]);
  const checks = (
    await h.db.query(
      `select conrelid::regclass::text as t, pg_get_constraintdef(oid) as def from pg_constraint where contype = 'c' and conrelid::regclass::text = any($1)`,
      [NEW_TABLES],
    )
  ).rows;
  for (const c of checks)
    assert.doesNotMatch(
      c.def,
      /'(sending|queued|scheduled|sent)'/,
      `${c.t}: ${c.def}`,
    );
});

test("no_new_functions_call_out", async () => {
  const h = await setup([...SQL]);
  const fns = (
    await h.db.query(
      `select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname like 'lh\\_%'`,
    )
  ).rows;
  assert.ok(fns.length >= 12);
  for (const f of fns) {
    assert.doesNotMatch(
      f.prosrc,
      /pg_net|dblink|net\.http|http_(get|post|put|request)|\bcurl\b|lo_import|\bprogram\b/i,
      f.proname,
    );
  }
});

test("every_new_function_has_explicit_privileges", async () => {
  const h = await setup([...SQL]);
  const fns = (
    await h.db
      .query(`select p.proname, p.oid::regprocedure::text as sig, p.proacl::text as acl,
        (select count(*)::int from aclexplode(coalesce(p.proacl, '{}')) a where a.grantee = 0) as pub
        from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'lh\\_%'`)
  ).rows;
  for (const f of fns) {
    assert.notEqual(f.acl, null, `${f.sig} has an explicit ACL`);
    assert.equal(f.pub, 0, `${f.sig} is not executable by PUBLIC`);
    for (const role of ["anon", "service_role"]) {
      const r = (
        await h.db.query(
          `select has_function_privilege($1, $2, 'execute') as v`,
          [role, f.sig],
        )
      ).rows[0];
      assert.equal(r.v, false, `${role} / ${f.sig}`);
    }
    const w = (
      await h.db.query(
        `select has_function_privilege('lead_hunter_worker', $1, 'execute') as v`,
        [f.sig],
      )
    ).rows[0].v;
    assert.equal(
      w,
      f.proname === "lh_is_do_not_contact",
      `worker execute on ${f.sig}`,
    );
  }
});

test("rollback_refuses_when_dnc_has_rows_then_succeeds_when_empty", async () => {
  const h = await setup([]);
  const old = await publicTables(h);
  const baseFns = (
    await h.db.query(
      `select oid::regprocedure::text as sig, (select string_agg(a, ',' order by a) from unnest(coalesce(proacl, '{}')::text[]) a) as acl from pg_proc where pronamespace = 'public'::regnamespace order by 1`,
    )
  ).rows;
  const baseSnap = await tableSnapshot(h, old);
  await h.apply([...SQL, SEED]);
  await h.db.exec(
    `insert into public.do_not_contact(value_type, value) values ('phone', '9876543210')`,
  );
  await assert.rejects(h.apply([ROLLBACK]), /refusing to drop/);
  assert.deepEqual(
    await publicTables(h),
    [...old, ...NEW_TABLES].sort(),
    "nothing was dropped",
  );
  assert.equal(
    (await h.db.query(`select count(*)::int c from public.do_not_contact`))
      .rows[0].c,
    1,
  );

  // an empty list can be rolled back: a fresh database with the files applied and no list rows
  const h2 = await setup([...SQL, SEED]);
  await h2.apply([ROLLBACK]);
  assert.deepEqual(
    await publicTables(h2),
    old,
    "only the five new tables are gone",
  );
  assert.equal(
    (
      await h2.db.query(
        `select count(*)::int c from pg_proc where pronamespace = 'public'::regnamespace and proname like 'lh\\_%'`,
      )
    ).rows[0].c,
    0,
  );
  assert.equal(
    (
      await h2.db.query(
        `select count(*)::int c from pg_roles where rolname = 'lead_hunter_worker'`,
      )
    ).rows[0].c,
    0,
  );
  assert.deepEqual(
    await tableSnapshot(h2, old),
    baseSnap,
    "old tables still unchanged",
  );
  const fnsAfter = (
    await h2.db.query(
      `select oid::regprocedure::text as sig, (select string_agg(a, ',' order by a) from unnest(coalesce(proacl, '{}')::text[]) a) as acl from pg_proc where pronamespace = 'public'::regnamespace and proname not like 'lh\\_%' order by 1`,
    )
  ).rows;
  assert.deepEqual(
    fnsAfter.map((f) => f.sig),
    baseFns.map((f) => f.sig),
    "old functions all still there",
  );
  await h2.apply([ROLLBACK]); // second run is clean
  await h2.apply([...SQL, SEED]); // and the files apply again afterwards
  assert.equal(
    (await h2.db.query(`select count(*)::int c from public.prospects`)).rows[0]
      .c,
    6,
  );
});

test("all_files_rerun_cleanly", async () => {
  const h = await setup([...SQL, SEED]);
  const count = async () =>
    (
      await h.db.query(
        `select (select count(*) from public.prospects)::int p, (select count(*) from public.prospect_activities)::int a, (select count(*) from public.do_not_contact)::int d`,
      )
    ).rows[0];
  const before = await count();
  const fnsBefore = (
    await h.db.query(
      `select oid::regprocedure::text as sig, (select string_agg(a, ',' order by a) from unnest(coalesce(proacl, '{}')::text[]) a) as acl from pg_proc where pronamespace = 'public'::regnamespace order by 1`,
    )
  ).rows;
  await h.apply([...SQL, SEED]);
  assert.deepEqual(await count(), before);
  const fnsAfter = (
    await h.db.query(
      `select oid::regprocedure::text as sig, (select string_agg(a, ',' order by a) from unnest(coalesce(proacl, '{}')::text[]) a) as acl from pg_proc where pronamespace = 'public'::regnamespace order by 1`,
    )
  ).rows;
  assert.deepEqual(fnsAfter, fnsBefore);
});
