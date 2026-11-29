import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup, U } from "./harness.mjs";

const FILES = ["01_normalization.sql", "02_core_tables.sql"];
const TABLES = ["campaigns", "search_jobs", "prospects", "prospect_activities"];
const PRIVS = [
  "select",
  "insert",
  "update",
  "delete",
  "truncate",
  "references",
  "trigger",
];
let h;
before(async () => {
  h = await setup(FILES);
});

const q = async (actor, sql, params) => (await h.as(actor, sql, params)).rows;
async function seedProspect() {
  return (
    await q(
      "owner",
      `insert into public.prospects(source, business_name) values ('manual','Seed Co') returning id`,
    )
  )[0].id;
}
async function seedAll() {
  const pid = await seedProspect();
  await q("owner", `insert into public.campaigns(name) values ('c')`);
  await q("owner", `insert into public.search_jobs(query) values ('q')`);
  await q(
    "owner",
    `insert into public.prospect_activities(prospect_id, kind) values ($1,'system')`,
    [pid],
  );
  return pid;
}

test("anon_and_public_have_no_privilege", () =>
  h.t(async () => {
    for (const t of TABLES) {
      for (const role of ["anon", "service_role"]) {
        for (const p of PRIVS) {
          const r = await q(
            "owner",
            `select has_table_privilege($1, 'public.${t}', $2) as v`,
            [role, p],
          );
          assert.equal(r[0].v, false, `${role} ${p} on ${t}`);
        }
      }
      const pub = await q(
        "owner",
        `select count(*)::int n from pg_class c, aclexplode(coalesce(c.relacl, '{}')) a where c.oid = 'public.${t}'::regclass and a.grantee = 0`,
      );
      assert.equal(pub[0].n, 0, `PUBLIC on ${t}`);
      for (const role of ["anon", "service_role"]) {
        for (const p of ["usage", "select", "update"]) {
          const s = await q(
            "owner",
            `select has_sequence_privilege($1, pg_get_serial_sequence('public.${t}', 'id'), $2) as v`,
            [role, p],
          );
          assert.equal(s[0].v, false, `${role} ${p} on ${t} sequence`);
        }
      }
    }
    const fns = await q(
      "owner",
      `select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'lh\\_%'`,
    );
    assert.ok(fns.length >= 4, "lh_ functions exist");
    for (const { sig } of fns) {
      for (const role of ["anon", "service_role"]) {
        const r = await q(
          "owner",
          `select has_function_privilege($1, $2, 'execute') as v`,
          [role, sig],
        );
        assert.equal(r[0].v, false, `${role} execute ${sig}`);
      }
    }
  }));

test("anon_sees_nothing", () =>
  h.t(async () => {
    await seedAll();
    for (const t of TABLES) {
      const s = await h.tryAs("anon", `select count(*) from public.${t}`);
      assert.equal(s.ok, false, `anon select ${t}`);
      assert.match(s.error, /permission denied/);
    }
    const i = await h.tryAs(
      "anon",
      `insert into public.campaigns(name) values ('x')`,
    );
    assert.match(i.error, /permission denied/);
  }));

for (const actor of ["norole", "speaker"]) {
  test(`${actor}_sees_zero_rows_and_cannot_write`, () =>
    h.t(async () => {
      const pid = await seedAll();
      for (const t of TABLES) {
        assert.equal(
          (await q(actor, `select count(*)::int n from public.${t}`))[0].n,
          0,
          `${actor} rows in ${t}`,
        );
      }
      const ins = [
        `insert into public.campaigns(name) values ('x')`,
        `insert into public.search_jobs(query) values ('x')`,
        `insert into public.prospects(source, business_name) values ('manual','x')`,
        `insert into public.prospect_activities(prospect_id, kind, created_by) values (${pid}, 'note', auth.uid())`,
      ];
      for (const s of ins) {
        const r = await h.tryAs(actor, s);
        assert.equal(r.ok, false, s);
        assert.match(r.error, /row-level security|permission denied/, s);
      }
      const u = await q(
        actor,
        `update public.prospects set notes = 'hacked' returning id`,
      );
      assert.equal(u.length, 0);
    }));
}

for (const actor of ["admin", "superadmin"]) {
  test(`${actor}_can_read_and_write`, () =>
    h.t(async () => {
      const [p] = await q(
        actor,
        `insert into public.prospects(source, business_name, phone) values ('manual','Acme','9876500000') returning id, status, duplicate_of`,
      );
      assert.equal(p.status, "new");
      const [u] = await q(
        actor,
        `update public.prospects set status = 'reviewed' where id = $1 returning status`,
        [p.id],
      );
      assert.equal(u.status, "reviewed");
      const [a] = await q(
        actor,
        `insert into public.prospect_activities(prospect_id, kind, created_by) values ($1, 'call', auth.uid()) returning created_by`,
        [p.id],
      );
      assert.equal(a.created_by, U[actor]);
      assert.equal(
        (
          await q(
            actor,
            `insert into public.campaigns(name) values ('c') returning created_by`,
          )
        )[0].created_by,
        U[actor],
      );
      assert.equal(
        (
          await q(
            actor,
            `insert into public.search_jobs(query, city) values ('dentist','Pune') returning status`,
          )
        )[0].status,
        "pending",
      );
      assert.equal(
        (await q(actor, `select count(*)::int n from public.prospects`))[0].n,
        1,
      );
    }));
}

test("staff_cannot_write_key_columns", () =>
  h.t(async () => {
    const pid = await seedProspect();
    for (const s of [
      `insert into public.prospects(source, business_name, phone_key) values ('manual','x','1')`,
      `insert into public.prospects(source, business_name, status) values ('manual','x','reviewed')`,
      `update public.prospects set duplicate_of = ${pid}`,
      `update public.prospects set email_key = 'a@b.c'`,
      `update public.prospects set domain_key = 'b.c'`,
      `update public.prospects set source = 'other'`,
    ]) {
      const r = await h.tryAs("admin", s);
      assert.equal(r.ok, false, s);
      assert.match(r.error, /permission denied/, s);
    }
  }));

test("activity_author_is_the_caller", () =>
  h.t(async () => {
    const pid = await seedProspect();
    const ins = (kind, by) =>
      h.tryAs(
        "admin",
        `insert into public.prospect_activities(prospect_id, kind, created_by) values (${pid}, '${kind}', ${by})`,
      );
    assert.equal((await ins("call", "auth.uid()")).ok, true);
    for (const [kind, by] of [
      ["call", `'${U.superadmin}'::uuid`],
      ["call", "null"],
      ["system", "null"],
      ["system", "auth.uid()"],
      ["legacy_contacted", "null"],
      ["legacy_contacted", "auth.uid()"],
    ]) {
      const r = await ins(kind, by);
      assert.equal(r.ok, false, `${kind} by ${by}`);
      assert.match(
        r.error,
        /row-level security|violates check/,
        `${kind} by ${by}`,
      );
    }
    const long = await h.tryAs(
      "admin",
      `insert into public.prospect_activities(prospect_id, kind, created_by, note) values (${pid}, 'note', auth.uid(), repeat('x', 501))`,
    );
    assert.match(long.error, /violates check|row-level/);
  }));

test("nobody_can_delete", () =>
  h.t(async () => {
    const pid = await seedAll();
    await q(
      "admin",
      `insert into public.prospect_activities(prospect_id, kind, created_by) values ($1, 'note', auth.uid())`,
      [pid],
    );
    for (const actor of ["admin", "superadmin"]) {
      for (const s of [
        `delete from public.prospects`,
        `delete from public.prospect_activities`,
        `update public.prospect_activities set note = 'x'`,
        `delete from public.campaigns`,
        `delete from public.search_jobs`,
        `truncate public.prospects`,
      ]) {
        const r = await h.tryAs(actor, s);
        assert.equal(r.ok, false, `${actor}: ${s}`);
        assert.match(r.error, /permission denied/, `${actor}: ${s}`);
      }
    }
  }));

test("service_role_has_no_access", () =>
  h.t(async () => {
    await seedAll();
    for (const t of TABLES) {
      for (const s of [
        `select count(*) from public.${t}`,
        `delete from public.${t}`,
        `truncate public.${t}`,
      ]) {
        const r = await h.tryAs("service", s);
        assert.equal(r.ok, false, s);
        assert.match(r.error, /permission denied for table/, s);
      }
    }
    for (const s of [
      `insert into public.campaigns(name) values ('x')`,
      `insert into public.search_jobs(query) values ('x')`,
      `insert into public.prospects(source, business_name) values ('manual','x')`,
      `update public.prospects set notes = 'x'`,
    ]) {
      const r = await h.tryAs("service", s);
      assert.equal(r.ok, false, s);
      assert.match(r.error, /permission denied for table/, s);
    }
  }));

test("status_values_enforced", () =>
  h.t(async () => {
    for (const st of ["queued", "sending", "scheduled", "sent"]) {
      const r = await h.tryAs(
        "owner",
        `insert into public.prospects(source, business_name, status) values ('manual','x','${st}')`,
      );
      assert.equal(r.ok, false, st);
      assert.match(r.error, /violates check constraint/);
    }
    const j = await h.tryAs(
      "owner",
      `insert into public.search_jobs(query, status) values ('x','sending')`,
    );
    assert.match(j.error, /violates check constraint/);
    const c = await h.tryAs(
      "owner",
      `insert into public.campaigns(name, status) values ('x','scheduled')`,
    );
    assert.match(c.error, /violates check constraint/);
    const w = await h.tryAs(
      "owner",
      `insert into public.prospects(source, business_name, website_status) values ('manual','x','whatever')`,
    );
    assert.match(w.error, /violates check constraint/);
  }));

test("draft_is_plain_text_and_stamped", () =>
  h.t(async () => {
    const [p] = await q(
      "admin",
      `insert into public.prospects(source, business_name, draft_en) values ('manual','x','Hello') returning id, draft_updated_at`,
    );
    assert.ok(p.draft_updated_at, "stamped on insert");
    const [u] = await q(
      "admin",
      `update public.prospects set draft_en = 'Hello again' where id = $1 returning draft_updated_at`,
      [p.id],
    );
    assert.ok(
      new Date(u.draft_updated_at) > new Date(p.draft_updated_at),
      "restamped on change",
    );
    const [n] = await q(
      "admin",
      `update public.prospects set notes = 'n' where id = $1 returning draft_updated_at`,
      [p.id],
    );
    assert.equal(
      new Date(n.draft_updated_at).getTime(),
      new Date(u.draft_updated_at).getTime(),
      "unchanged when draft unchanged",
    );
    const cols = await q(
      "owner",
      `select table_name, column_name from information_schema.columns where table_schema = 'public' and table_name in ('campaigns','search_jobs','prospects','prospect_activities')`,
    );
    const bad = cols.filter((c) =>
      /(^|_)(send|sent|queue|queued|schedule|scheduled|outbox|template_body|message_body|whatsapp_status)(_|$)/.test(
        c.column_name,
      ),
    );
    assert.deepEqual(bad, []);
  }));
