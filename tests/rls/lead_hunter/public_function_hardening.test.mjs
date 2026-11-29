import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const BASE = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
];
const HARDEN = "05_harden_public_function_execute.sql";
const ROLLBACK = "05_rollback_harden_public_function_execute.sql";
const TWO = [
  "get_invoice_with_client(bigint,text)",
  "get_proposal_with_lead(bigint,text)",
];

// ACL (sorted), definition hash and flags of every function in public, plus the ACL of every public table.
async function snapshot(h) {
  const fns = (
    await h.db.query(`
      select p.oid::regprocedure::text as sig, p.prosecdef, p.proconfig::text as cfg, md5(p.prosrc) as src,
             (select string_agg(a, ',' order by a) from unnest(coalesce(p.proacl, '{}')::text[]) a) as acl
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1`)
  ).rows;
  const tables = (
    await h.db.query(`
      select c.oid::regclass::text as t, (select string_agg(a, ',' order by a) from unnest(coalesce(c.relacl, '{}')::text[]) a) as acl
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','v','S') order by 1`)
  ).rows;
  return { fns: Object.fromEntries(fns.map((f) => [f.sig, f])), tables };
}
const hasPublic = (f) => f.acl.split(",").some((a) => a.startsWith("=X/"));

async function seed(h) {
  const q = async (sql) => (await h.as("owner", sql)).rows[0];
  const lead = await q(
    `insert into public.leads(name, email, phone, status) values ('Lead One','lead@x.example','+91 90000 00001','inquiry') returning id`,
  );
  const client = await q(
    `insert into public.clients(name, email) values ('Client One','client@x.example') returning id`,
  );
  const prop = await q(
    `insert into public.proposals(title, lead_id, share_token) values ('Prop One', ${lead.id}, 'tok-p') returning id`,
  );
  const inv = await q(
    `insert into public.invoices(invoice_number, client_id, share_token) values ('INV-1', ${client.id}, 'tok-i') returning id`,
  );
  const inv2 = await q(
    `insert into public.invoices(invoice_number) values ('INV-NOTOKEN') returning id`,
  );
  const prop2 = await q(
    `insert into public.proposals(title) values ('Prop NoToken') returning id`,
  );
  return { prop: prop.id, inv: inv.id, inv2: inv2.id, prop2: prop2.id };
}
const callInv = (h, actor, id, tok) =>
  h
    .as(actor, `select public.get_invoice_with_client($1, $2) as v`, [id, tok])
    .then((r) => r.rows[0].v);
const callProp = (h, actor, id, tok) =>
  h
    .as(actor, `select public.get_proposal_with_lead($1, $2) as v`, [id, tok])
    .then((r) => r.rows[0].v);

test("hardening_changes_only_the_two_functions_and_removes_only_public", async () => {
  const h = await setup(BASE);
  const before = await snapshot(h);
  for (const sig of TWO)
    assert.equal(
      hasPublic(before.fns[sig]),
      true,
      `${sig} open to PUBLIC before`,
    );
  await h.apply([HARDEN]);
  const after = await snapshot(h);
  assert.deepEqual(
    Object.keys(after.fns),
    Object.keys(before.fns),
    "no function added or dropped",
  );
  for (const [sig, f] of Object.entries(after.fns)) {
    assert.equal(f.src, before.fns[sig].src, `${sig} body unchanged`);
    assert.equal(
      f.prosecdef,
      before.fns[sig].prosecdef,
      `${sig} security definer flag unchanged`,
    );
    assert.equal(f.cfg, before.fns[sig].cfg, `${sig} config unchanged`);
    if (TWO.includes(sig)) {
      assert.equal(hasPublic(f), false, `${sig} no longer open to PUBLIC`);
      for (const role of [
        "anon",
        "authenticated",
        "service_role",
        "postgres",
      ]) {
        assert.ok(
          f.acl.includes(`${role}=X/postgres`),
          `${sig} explicitly granted to ${role}`,
        );
      }
      assert.equal(
        f.acl,
        before.fns[sig].acl
          .split(",")
          .filter((a) => !a.startsWith("=X/"))
          .sort()
          .join(","),
        `${sig}: only PUBLIC removed`,
      );
    } else {
      assert.equal(f.acl, before.fns[sig].acl, `${sig} privileges unchanged`);
    }
  }
  assert.deepEqual(
    after.tables,
    before.tables,
    "no table or sequence privilege changed",
  );
});

test("valid_token_returns_data_for_anon_authenticated_and_service_role", async () => {
  const h = await setup([...BASE, HARDEN]);
  await h.t(async () => {
    const ids = await seed(h);
    for (const actor of ["anon", "norole", "speaker", "admin", "service"]) {
      const inv = await callInv(h, actor, ids.inv, "tok-i");
      assert.equal(inv.id, ids.inv, `${actor} invoice`);
      assert.equal(inv.invoice_number, "INV-1");
      assert.equal(inv.client.name, "Client One");
      const prop = await callProp(h, actor, ids.prop, "tok-p");
      assert.equal(prop.id, ids.prop, `${actor} proposal`);
      assert.equal(prop.title, "Prop One");
      assert.equal(prop.lead.name, "Lead One");
    }
  });
});

test("wrong_or_null_token_returns_nothing", async () => {
  const h = await setup([...BASE, HARDEN]);
  await h.t(async () => {
    const ids = await seed(h);
    for (const actor of ["anon", "norole", "service"]) {
      for (const tok of ["wrong", "", null, "TOK-I", "tok-p"]) {
        assert.equal(
          await callInv(h, actor, ids.inv, tok),
          null,
          `${actor} invoice token ${JSON.stringify(tok)}`,
        );
      }
      for (const tok of ["wrong", "", null, "tok-i"]) {
        assert.equal(
          await callProp(h, actor, ids.prop, tok),
          null,
          `${actor} proposal token ${JSON.stringify(tok)}`,
        );
      }
      assert.equal(
        await callInv(h, actor, ids.inv2, null),
        null,
        `${actor}: null token never matches a row without a token`,
      );
      assert.equal(
        await callProp(h, actor, ids.prop2, null),
        null,
        `${actor}: null token never matches a proposal without a token`,
      );
      assert.equal(
        await callInv(h, actor, ids.inv + 999, "tok-i"),
        null,
        `${actor}: right token, wrong id`,
      );
    }
  });
});

test("worker_gets_permission_denied", async () => {
  const h = await setup([...BASE, HARDEN]);
  await h.t(async () => {
    const ids = await seed(h);
    for (const s of [
      `select public.get_invoice_with_client(${ids.inv}, 'tok-i')`,
      `select public.get_proposal_with_lead(${ids.prop}, 'tok-p')`,
      `select public.get_invoice_with_client(${ids.inv}, null)`,
    ]) {
      const r = await h.tryAs("worker", s);
      assert.equal(r.ok, false, s);
      assert.match(r.error, /permission denied for function/, s);
    }
  });
});

test("running_05_twice_is_clean", async () => {
  const h = await setup(BASE);
  await h.apply([HARDEN]);
  const once = await snapshot(h);
  await h.apply([HARDEN]);
  assert.deepEqual(await snapshot(h), once);
});

test("rollback_restores_public_execute_and_is_repeatable", async () => {
  const h = await setup(BASE);
  const original = await snapshot(h);
  await h.apply([HARDEN]);
  await h.apply([ROLLBACK]);
  const rolled = await snapshot(h);
  assert.deepEqual(
    rolled,
    original,
    "ACLs, bodies and flags are back to the original",
  );
  await h.apply([ROLLBACK]);
  assert.deepEqual(await snapshot(h), original, "rollback twice is clean");
  await h.t(async () => {
    const ids = await seed(h);
    const r = await h.tryAs(
      "worker",
      `select public.get_invoice_with_client(${ids.inv}, 'tok-i')`,
    );
    assert.equal(
      r.ok,
      true,
      "PUBLIC execute is back (the worker can run it again)",
    );
  });
  await h.apply([HARDEN]);
  assert.equal(
    hasPublic((await snapshot(h)).fns[TWO[0]]),
    false,
    "hardening applies again after a rollback",
  );
});
