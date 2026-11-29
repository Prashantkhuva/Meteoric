import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
  "05_harden_public_function_execute.sql",
];
const NEW_TABLES = [
  "campaigns",
  "search_jobs",
  "prospects",
  "prospect_activities",
  "do_not_contact",
];
// Old public functions the worker may execute on purpose. Starts empty and must stay empty unless the owner agrees.
const ALLOWED_OLD_FUNCTIONS = [];
let h;
before(async () => {
  h = await setup(FILES);
});

const q = async (actor, sql, params) => (await h.as(actor, sql, params)).rows;
let n = 0;
const wins = (o = {}) => {
  n += 1;
  return q(
    "worker",
    `insert into public.prospects(source, business_name, phone, email, website)
     values ('serpapi', $1, $2, $3, $4) returning id, status, duplicate_of, phone_key`,
    [
      o.name ?? `W Biz ${n}`,
      "phone" in o ? o.phone : `97000${String(n).padStart(5, "0")}`,
      "email" in o ? o.email : `w${n}@w${n}.example`,
      "website" in o ? o.website : `https://w${n}.example`,
    ],
  ).then((r) => r[0]);
};
const get = async (id) =>
  (await q("owner", `select * from public.prospects where id = $1`, [id]))[0];
const list = async () =>
  await q(
    "owner",
    `select value_type, value from public.do_not_contact order by id`,
  );

test("worker_can_do_its_job", () =>
  h.t(async () => {
    const [camp] = await q(
      "owner",
      `insert into public.campaigns(name) values ('c') returning id`,
    );
    const [job] = await q(
      "worker",
      `insert into public.search_jobs(campaign_id, query, city, category) values ($1, 'dentist', 'Pune', 'dentist') returning id, status, requested_by`,
      [camp.id],
    );
    assert.equal(job.status, "pending");
    assert.equal(job.requested_by, null);
    await q(
      "worker",
      `update public.search_jobs set status = 'running', started_at = now() where id = $1`,
      [job.id],
    );
    const p = await wins();
    assert.equal(p.status, "new");
    const [u] = await q(
      "worker",
      `update public.prospects set score = 7, score_reason = 'no site', website_status = 'no_website', draft_en = 'Hi', area = 'Kharadi', address = 'x', source_url = 'https://maps.example/1', enrichment = '{"a":1}' where id = $1 returning score`,
      [p.id],
    );
    assert.equal(u.score, 7);
    await q(
      "worker",
      `insert into public.prospect_activities(prospect_id, kind, note) values ($1, 'system', 'found')`,
      [p.id],
    );
    await q(
      "worker",
      `update public.search_jobs set status = 'done', result_count = 1, finished_at = now(), error = null where id = $1`,
      [job.id],
    );
    assert.equal(
      (
        await q(
          "worker",
          `select public.lh_is_do_not_contact('9876543210', null, null) as v`,
        )
      )[0].v,
      false,
    );
    assert.equal(
      (await q("worker", `select count(*)::int c from public.campaigns`))[0].c,
      1,
    );
  }));

test("worker_insert_is_new_only", () =>
  h.t(async () => {
    const a = await q(
      "owner",
      `insert into public.prospects(source, business_name, phone) values ('manual','A','9100000001') returning id`,
    );
    for (const s of [
      `insert into public.prospects(source, business_name, status) values ('serpapi','x','reviewed')`,
      `insert into public.prospects(source, business_name, status) values ('serpapi','x','do_not_contact')`,
      `insert into public.prospects(source, business_name, duplicate_of) values ('serpapi','x',${a[0].id})`,
      `insert into public.prospects(source, business_name, phone_key) values ('serpapi','x','1')`,
      `insert into public.prospects(source, business_name, notes) values ('serpapi','x','n')`,
    ]) {
      const r = await h.tryAs("worker", s);
      assert.equal(r.ok, false, s);
      assert.match(r.error, /permission denied/, s);
    }
  }));

test("worker_insert_matching_dnc_becomes_dnc_row", () =>
  h.t(async () => {
    const [a] = await q(
      "admin",
      `insert into public.prospects(source, business_name, phone) values ('manual','A','9200000001') returning id`,
    );
    await q("admin", `select public.lh_mark_do_not_contact($1)`, [a.id]);
    const before = await list();
    const b = await wins({
      phone: "+91 92000 00001",
      email: "agency@w.example",
      website: "https://agency-w.example",
    });
    assert.equal(b.status, "do_not_contact");
    assert.equal(b.duplicate_of, null);
    assert.deepEqual(
      await list(),
      before,
      "matched row's own keys are not copied",
    );
  }));

test("worker_insert_matching_older_prospect_becomes_duplicate", () =>
  h.t(async () => {
    const [a] = await q(
      "owner",
      `insert into public.prospects(source, business_name, phone) values ('manual','A','9300000001') returning id`,
    );
    const b = await wins({ phone: "9300000001" });
    assert.equal(b.status, "duplicate");
    assert.equal(b.duplicate_of, a.id);
  }));

test("worker_update_of_phone_reruns_guards", () =>
  h.t(async () => {
    const [a] = await q(
      "admin",
      `insert into public.prospects(source, business_name, phone) values ('manual','A','9400000001') returning id`,
    );
    const [o] = await q(
      "owner",
      `insert into public.prospects(source, business_name, phone) values ('manual','O','9400000002') returning id`,
    );
    await q("admin", `select public.lh_mark_do_not_contact($1)`, [a.id]);
    const p1 = await wins();
    await q(
      "worker",
      `update public.prospects set phone = '9400000001' where id = $1`,
      [p1.id],
    );
    assert.equal((await get(p1.id)).status, "do_not_contact");
    const p2 = await wins();
    await q(
      "worker",
      `update public.prospects set phone = '9400000002' where id = $1`,
      [p2.id],
    );
    const r = await get(p2.id);
    assert.equal(r.status, "duplicate");
    assert.equal(r.duplicate_of, o.id);
  }));

test("worker_cannot_fake_contact", () =>
  h.t(async () => {
    const [a] = await q(
      "owner",
      `insert into public.prospects(source, business_name) values ('manual','A') returning id`,
    );
    for (const kind of [
      "call",
      "whatsapp",
      "email_manual",
      "note",
      "status_change",
      "legacy_contacted",
    ]) {
      const r = await h.tryAs(
        "worker",
        `insert into public.prospect_activities(prospect_id, kind) values (${a.id}, '${kind}')`,
      );
      assert.equal(r.ok, false, kind);
      assert.match(r.error, /row-level security|violates check/, kind);
    }
    const r2 = await h.tryAs(
      "worker",
      `insert into public.prospect_activities(prospect_id, kind, created_by) values (${a.id}, 'system', '${"00000000-0000-0000-0000-0000000000d4"}')`,
    );
    assert.equal(r2.ok, false);
    const st = await h.tryAs(
      "worker",
      `update public.prospects set status = 'contacted' where id = ${a.id}`,
    );
    assert.match(st.error, /permission denied/);
    await q(
      "admin",
      `update public.prospects set status = 'shortlisted' where id = $1`,
      [a.id],
    );
    const u = await q(
      "worker",
      `update public.prospects set score = 9 where id = $1 returning id`,
      [a.id],
    );
    assert.equal(u.length, 0, "worker cannot touch a row staff has progressed");
    assert.equal(
      (
        await q(
          "worker",
          `update public.search_jobs set status = 'done' returning id`,
        )
      ).length,
      0,
    );
  }));

test("worker_cannot_read_or_write_dnc", () =>
  h.t(async () => {
    const [a] = await q(
      "admin",
      `insert into public.prospects(source, business_name, phone) values ('manual','A','9500000001') returning id`,
    );
    await q("admin", `select public.lh_mark_do_not_contact($1)`, [a.id]);
    for (const s of [
      `select * from public.do_not_contact`,
      `insert into public.do_not_contact(value_type, value) values ('phone', '9876543210')`,
      `update public.do_not_contact set reason = 'x'`,
      `delete from public.do_not_contact`,
      `truncate public.do_not_contact`,
      `select public.lh_mark_do_not_contact(${a.id})`,
      `select public.lh_normalize_phone('1')`,
      `select public.lh_normalize_email('a@b.c')`,
      `select public.lh_business_domain('b.c')`,
      `select public.lh_keys_listed('9500000001', null, null)`,
    ]) {
      const r = await h.tryAs("worker", s);
      assert.equal(r.ok, false, s);
      assert.match(r.error, /permission denied/, s);
    }
    assert.equal(
      (
        await q(
          "worker",
          `select public.lh_is_do_not_contact('9500000001', null, null) as v`,
        )
      )[0].v,
      true,
    );
  }));

test("worker_cannot_touch_old_tables", () =>
  h.t(async () => {
    const tables = await q(
      "owner",
      `select schemaname || '.' || tablename as t from pg_tables
        where schemaname in ('public', 'auth', 'storage') and not (schemaname = 'public' and tablename = any($1))`,
      [NEW_TABLES],
    );
    assert.ok(tables.length > 10, "old tables enumerated");
    for (const { t } of tables) {
      for (const p of ["select", "insert", "update", "delete", "truncate"]) {
        const r = await q(
          "owner",
          `select has_table_privilege('lead_hunter_worker', $1, $2) as v`,
          [t, p],
        );
        assert.equal(r[0].v, false, `${p} on ${t}`);
      }
      const s = await h.tryAs("worker", `select count(*) from ${t}`);
      assert.equal(s.ok, false, t);
      assert.match(s.error, /permission denied/, t);
    }
  }));

test("worker_cannot_delete_or_truncate", () =>
  h.t(async () => {
    for (const t of NEW_TABLES) {
      for (const s of [`delete from public.${t}`, `truncate public.${t}`]) {
        const r = await h.tryAs("worker", s);
        assert.equal(r.ok, false, s);
        assert.match(r.error, /permission denied/, s);
      }
    }
    assert.match(
      (
        await h.tryAs(
          "worker",
          `update public.prospect_activities set note = 'x'`,
        )
      ).error,
      /permission denied/,
    );
  }));

test("worker_cannot_use_old_public_functions", () =>
  h.t(async () => {
    const fns = await q(
      "owner",
      `select p.oid::regprocedure::text as sig, p.pronargs as nargs
         from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
        where ns.nspname = 'public' and p.proname not like 'lh\\_%'
          and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`,
    );
    assert.ok(fns.length > 0, "old public functions enumerated");
    const open = [];
    for (const f of fns) {
      const r = await q(
        "owner",
        `select has_function_privilege('lead_hunter_worker', $1, 'execute') as v`,
        [f.sig],
      );
      if (r[0].v && !ALLOWED_OLD_FUNCTIONS.includes(f.sig)) open.push(f);
    }
    // behaviour check for the ones that are open and take no arguments: must raise or return nothing
    for (const f of open.filter((x) => x.nargs === 0)) {
      const r = await h.tryAs(
        "worker",
        `select * from ${f.sig.replace("()", "")}()`,
      );
      if (r.ok)
        assert.equal(r.rows.length, 0, `worker read data from ${f.sig}`);
    }
    assert.deepEqual(
      open.map((f) => f.sig),
      [],
      "old public functions executable by the worker",
    );
  }));

test("worker_role_flags", () =>
  h.t(async () => {
    const [r] = await q(
      "owner",
      `select rolsuper, rolbypassrls, rolcanlogin, rolcreaterole, rolcreatedb, rolreplication from pg_roles where rolname = 'lead_hunter_worker'`,
    );
    assert.deepEqual(r, {
      rolsuper: false,
      rolbypassrls: false,
      rolcanlogin: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolreplication: false,
    });
    const m = await q(
      "owner",
      `select count(*)::int c from pg_auth_members where member = 'lead_hunter_worker'::regrole`,
    );
    assert.equal(m[0].c, 0, "worker is a member of no other role");
  }));
