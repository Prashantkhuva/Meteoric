import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { pg17Available, startPg17 } from "./pg17.mjs";

// Same checks as worker_login.test.mjs, on real PostgreSQL 17 (embedded, local, data dir inside .tmp/).
// A superuser connection is used only to switch into the login role; the owner role cannot do that.
const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
  "06_worker_login_role.sql",
];
const PORT = 54392; // not the port used by pg17_rollback.test.mjs, so the two files can run at the same time
const available = await pg17Available();
const opts = {
  skip: available
    ? false
    : "embedded-postgres/pg not installed (npm i --no-save embedded-postgres@17.12.0-beta.19 pg)",
};

let s;
let su;
before(async () => {
  if (!available) return;
  s = await startPg17({ port: PORT });
  const pg = await import("pg");
  const Client = pg.default?.Client ?? pg.Client;
  su = new Client({
    host: "localhost",
    port: PORT,
    user: "postgres",
    password: "postgres",
    database: "lh",
  });
  await su.connect();
  await s.apply(FILES);
});
after(async () => {
  if (su) await su.end().catch(() => {});
  if (s) await s.stop();
});

test(
  "the repo migrations and the Phase 1 files apply on PostgreSQL 17",
  opts,
  () => {
    assert.match(s.info.v, /^PostgreSQL 17\./);
    assert.deepEqual(s.failedMigrations, [], "repo migrations apply");
  },
);

test(
  "lh_worker_login has the expected attributes and no password",
  opts,
  async () => {
    const { rows } = await su.query(
      `select rolcanlogin, rolsuper, rolbypassrls, rolinherit, rolcreaterole, rolcreatedb, rolreplication,
            rolpassword is null as no_password
       from pg_authid
      where rolname = 'lh_worker_login'`,
    );
    assert.deepEqual(rows[0], {
      rolcanlogin: true,
      rolsuper: false,
      rolbypassrls: false,
      rolinherit: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolreplication: false,
      no_password: true,
    });
  },
);

test(
  "lh_worker_login is a member of lead_hunter_worker and of nothing else",
  opts,
  async () => {
    const { rows } = await su.query(
      `select r.rolname from pg_auth_members m
       join pg_roles u on u.oid = m.member
       join pg_roles r on r.oid = m.roleid
      where u.rolname = 'lh_worker_login'`,
    );
    assert.deepEqual(
      rows.map((x) => x.rolname),
      ["lead_hunter_worker"],
    );
  },
);

test(
  "after SET ROLE lead_hunter_worker, session_user stays lh_worker_login and the check works",
  opts,
  async () => {
    await su.query(
      "set session authorization lh_worker_login; set role lead_hunter_worker",
    );
    try {
      const { rows: who } = await su.query(
        `select session_user::text as s, current_user::text as c`,
      );
      assert.deepEqual(who[0], {
        s: "lh_worker_login",
        c: "lead_hunter_worker",
      });
      const { rows: r } = await su.query(
        `select public.lh_is_do_not_contact('9000000001', null, null) as listed`,
      );
      assert.equal(r[0].listed, false);
    } finally {
      await su.query("reset role; set session authorization postgres");
    }
  },
);

test("the login without SET ROLE has no table privilege", opts, async () => {
  await su.query("set session authorization lh_worker_login");
  try {
    await su.query("begin");
    await assert.rejects(
      su.query(`select id from public.prospects`),
      /permission denied/,
    );
    await su.query("rollback");
  } finally {
    await su.query("rollback").catch(() => {});
    await su.query("reset role; set session authorization postgres");
  }
});
