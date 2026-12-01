import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
  "06_worker_login_role.sql",
];

let h;
before(async () => {
  h = await setup(FILES);
});

// Connect as the login role, then take the worker role. Always reset afterwards.
async function asWorkerLogin(fn) {
  await h.db.exec(
    "set session authorization lh_worker_login; set role lead_hunter_worker",
  );
  try {
    return await fn();
  } finally {
    await h.db.exec("reset role; set session authorization postgres");
  }
}

test("lh_worker_login is a login role with no superuser, RLS bypass, role or database creation", () =>
  h.t(async () => {
    const [r] = (
      await h.db.query(
        `select rolcanlogin, rolsuper, rolbypassrls, rolinherit, rolcreaterole, rolcreatedb, rolreplication
         from pg_roles where rolname = 'lh_worker_login'`,
      )
    ).rows;
    assert.deepEqual(r, {
      rolcanlogin: true,
      rolsuper: false,
      rolbypassrls: false,
      rolinherit: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolreplication: false,
    });
  }));

test("lh_worker_login is a member of lead_hunter_worker and of nothing else", () =>
  h.t(async () => {
    const rows = (
      await h.db.query(
        `select r.rolname from pg_auth_members m
           join pg_roles u on u.oid = m.member
           join pg_roles r on r.oid = m.roleid
         where u.rolname = 'lh_worker_login'`,
      )
    ).rows.map((x) => x.rolname);
    assert.deepEqual(rows, ["lead_hunter_worker"]);
  }));

test("lh_worker_login has no password set by the file", () =>
  h.t(async () => {
    const [r] = (
      await h.db.query(
        `select rolpassword is null as no_password from pg_authid where rolname = 'lh_worker_login'`,
      )
    ).rows;
    assert.equal(r.no_password, true);
  }));

test("connected as lh_worker_login and in lead_hunter_worker, the do-not-contact check works", () =>
  h.t(async () => {
    await asWorkerLogin(async () => {
      const [who] = (
        await h.db.query(
          `select session_user::text as s, current_user::text as c`,
        )
      ).rows;
      assert.deepEqual(who, { s: "lh_worker_login", c: "lead_hunter_worker" });
      const [r] = (
        await h.db.query(
          `select public.lh_is_do_not_contact('9000000001', null, null) as listed`,
        )
      ).rows;
      assert.equal(r.listed, false);
    });
  }));

// Runs one statement that must fail. A savepoint keeps the wrapping transaction usable afterwards.
async function expectError(sql, pattern) {
  await h.db.exec("savepoint probe");
  let message = null;
  try {
    await h.db.query(sql);
  } catch (e) {
    message = String(e.message);
  }
  await h.db.exec("rollback to savepoint probe; release savepoint probe");
  assert.ok(message !== null, `expected an error for: ${sql}`);
  assert.match(message, pattern);
}

test("the login alone, without SET ROLE, has no table or function privilege", () =>
  h.t(async () => {
    await h.db.exec("set session authorization lh_worker_login");
    try {
      await expectError(`select id from public.prospects`, /permission denied/);
      await expectError(
        `select public.lh_is_do_not_contact('9000000001', null, null)`,
        /permission denied/,
      );
    } finally {
      await h.db.exec("reset role; set session authorization postgres");
    }
  }));

test("the worker cannot read the do-not-contact list directly", () =>
  h.t(async () => {
    await asWorkerLogin(async () => {
      await expectError(
        `select id from public.do_not_contact`,
        /permission denied/,
      );
    });
  }));

test("a session that is not a member of lead_hunter_worker is refused by the check", () =>
  h.t(async () => {
    await h.db.exec(
      "set session authorization authenticator; set local role authenticated",
    );
    try {
      await expectError(
        `select public.lh_is_do_not_contact('9000000001', null, null)`,
        /forbidden/,
      );
    } finally {
      await h.db.exec("reset role; set session authorization postgres");
    }
  }));
