// Real PostgreSQL 17 (embedded-postgres) with a Supabase-like OWNER: not a superuser, but createrole/createdb/bypassrls.
// Install once, without touching package.json:  npm i --no-save embedded-postgres@17.12.0-beta.19 pg
// The data directory lives inside this project (.tmp/), never on another drive location.
import fs from "node:fs";
import path from "node:path";
import { repoRoot, proposedDir } from "./harness.mjs";

export async function pg17Available() {
  try {
    await import("embedded-postgres");
    await import("pg");
    return true;
  } catch {
    return false;
  }
}

export async function startPg17({ port = 54391 } = {}) {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const pg = await import("pg");
  const Client = pg.default?.Client ?? pg.Client;
  const dir = path.join(repoRoot, ".tmp", `pg17-${Date.now()}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const server = new EmbeddedPostgres({
    databaseDir: dir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: false,
  });
  await server.initialise();
  await server.start();
  try {
    return await setupServer(server, Client, dir, port);
  } catch (e) {
    await server.stop().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}

async function setupServer(server, Client, dir, port) {
  const connect = async (user, password, database = "postgres") => {
    const c = new Client({ host: "localhost", port, user, password, database });
    await c.connect();
    return c;
  };
  const su = await connect("postgres", "postgres");
  await su.query(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create role authenticator nologin noinherit; grant anon, authenticated, service_role to authenticator;
    create role supa_owner login password 'owner' createrole createdb bypassrls;`);
  await su.query(`create database lh owner supa_owner`); // CREATE DATABASE cannot share a multi-statement query
  await su.end();

  const owner = await connect("supa_owner", "owner", "lh");
  const info = (
    await owner.query(
      `select version() as v, (select rolsuper from pg_roles where rolname = current_user) as su`,
    )
  ).rows[0];

  // Supabase stand-ins, executed by the non-superuser owner (the role lines are done above by the superuser).
  const stubs = fs
    .readFileSync(path.join(repoRoot, "tests/rls/stubs.sql"), "utf8")
    .split("\n")
    .filter((l) => !l.startsWith("create role anon"))
    .join("\n");
  await owner.query(stubs);
  const migDir = path.join(repoRoot, "supabase/migrations");
  const failed = [];
  for (const f of fs
    .readdirSync(migDir)
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    try {
      await owner.query(fs.readFileSync(path.join(migDir, f), "utf8"));
    } catch (e) {
      await owner.query("rollback").catch(() => {});
      failed.push(`${f}: ${e.message}`);
    }
  }

  const apply = async (files) => {
    for (const f of files) {
      try {
        await owner.query(fs.readFileSync(path.join(proposedDir, f), "utf8"));
      } catch (e) {
        await owner.query("rollback").catch(() => {});
        throw e;
      }
    }
  };
  const stop = async () => {
    await owner.end().catch(() => {});
    await server.stop().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { owner, apply, stop, info, failedMigrations: failed };
}
