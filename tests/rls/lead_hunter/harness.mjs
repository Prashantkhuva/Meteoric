// PGlite harness for the Lead Hunter Phase 1 tests: existing migrations + Supabase stubs + proposed SQL.
// Emulation only: it proves SQL and policy logic, not live project settings.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, "../../..");
export const proposedDir = path.join(repoRoot, "supabase/proposed/lead-hunter");

export const U = {
  norole: "00000000-0000-0000-0000-0000000000a1",
  speaker: "00000000-0000-0000-0000-0000000000c3",
  admin: "00000000-0000-0000-0000-0000000000d4",
  superadmin: "00000000-0000-0000-0000-00000000000f",
};

const ACTORS = {
  owner: null,
  anon: { role: "anon" },
  norole: { role: "authenticated", sub: U.norole },
  speaker: { role: "authenticated", sub: U.speaker },
  admin: { role: "authenticated", sub: U.admin },
  superadmin: { role: "authenticated", sub: U.superadmin },
  service: { role: "service_role" },
  worker: { session: "lead_hunter_worker" },
};

// Lead Hunter copies in supabase/migrations/ start with <digits>_lh_. Tests load the proposed files instead,
// so those copies are skipped unless a test asks for them (includeLhMigrations).
const LH_MIGRATION = /^\d+_lh_/;

export async function setup(files = [], { includeLhMigrations = false } = {}) {
  const db = new PGlite();
  await db.exec(
    fs.readFileSync(path.join(repoRoot, "tests/rls/stubs.sql"), "utf8"),
  );
  const migDir = path.join(repoRoot, "supabase/migrations");
  const migrations = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .filter((f) => includeLhMigrations || !LH_MIGRATION.test(f))
    .sort();
  const failed = [];
  for (const f of migrations) {
    try {
      await db.exec(fs.readFileSync(path.join(migDir, f), "utf8"));
    } catch (e) {
      failed.push(`${f}: ${String(e.message).split("\n")[0]}`);
    }
  }
  const apply = async (list) => {
    for (const f of list) {
      try {
        await db.exec(fs.readFileSync(path.join(proposedDir, f), "utf8"));
      } catch (e) {
        await db.exec("rollback").catch(() => {}); // a failed file leaves its own begin open, like a failed psql script
        throw e;
      }
    }
  };
  // Like Supabase: a login role (authenticator) that is NOT a superuser switches to anon/authenticated/service_role.
  // session_user must be that login role, or functions that look at session_user would see the superuser.
  await db.exec(
    `create role authenticator nologin noinherit; grant anon, authenticated, service_role to authenticator;`,
  );
  await apply(files);
  await db.exec(`
    insert into auth.users(id,email) values
      ('${U.norole}','nobody@test.invalid'),('${U.speaker}','speaker@test.invalid'),
      ('${U.admin}','admin@test.invalid'),('${U.superadmin}','owner@test.invalid') on conflict do nothing;
    insert into public.user_roles(user_id, role, can_manage_users) values
      ('${U.speaker}','speaker',false),('${U.admin}','admin',false),('${U.superadmin}','superadmin',true)
      on conflict do nothing;`);

  // Run statement as an actor inside the open transaction. Throws on error (statement rolled back).
  async function as(actor, sql, params = []) {
    const a = ACTORS[actor];
    if (a === undefined) throw new Error(`unknown actor ${actor}`);
    await db.exec("savepoint lh_as");
    try {
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [
        a?.sub ? JSON.stringify({ sub: a.sub, role: "authenticated" }) : "",
      ]);
      if (a?.role)
        await db.exec(
          `set local session authorization authenticator; set local role ${a.role}`,
        );
      if (a?.session)
        await db.exec(`set local session authorization ${a.session}`);
      const r = await db.query(sql, params);
      await db.exec(
        "reset role; set session authorization postgres; release savepoint lh_as",
      );
      return r;
    } catch (e) {
      await db.exec(
        "rollback to savepoint lh_as; release savepoint lh_as; reset role; set session authorization postgres",
      );
      throw e;
    }
  }
  async function tryAs(actor, sql, params = []) {
    try {
      return { ok: true, rows: (await as(actor, sql, params)).rows };
    } catch (e) {
      return { ok: false, error: String(e.message) };
    }
  }
  // Every test body runs in a transaction that is always rolled back.
  async function t(fn) {
    await db.exec("begin");
    try {
      await fn();
    } finally {
      await db.exec("rollback");
      await db.exec("reset role; set session authorization postgres");
    }
  }
  return { db, as, tryAs, t, apply, failedMigrations: failed };
}
