import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
  "05_harden_public_function_execute.sql",
  "seed/legacy_contacted_prospects.sql",
];
// Source of truth: Lead Hunter docs/old-contacted-leads.csv (6 rows: 6 phones, 2 emails).
const EXPECTED = [
  ["Flavours Street Cafe", "9764753355", null, "whatsapp"],
  ["Kumar Pacific mall", "2067256888", "info@kumarpacificmall.com", "email"],
  [
    "Punebestdentist.com, Dental Clinic, Kharadi",
    "9876549110",
    null,
    "whatsapp",
  ],
  ["Rajasthali Indian Souvenirs Art & Crafts", "9822318015", null, "whatsapp"],
  ["Silkyworld Antiques Store", "9860834454", null, "whatsapp"],
  ["Teeth", "7770015999", "teethbythukral@gmail.com", "email"],
];
let h;
before(async () => {
  h = await setup(FILES);
});

const q = async (actor, sql, params) => (await h.as(actor, sql, params)).rows;
const legacy = () =>
  q(
    "owner",
    `select p.*, (select count(*)::int from public.prospect_activities a where a.prospect_id = p.id and a.kind = 'legacy_contacted') as acts
       from public.prospects p where p.source = 'legacy_csv' order by p.source_ref::int`,
  );

test("seed_creates_exactly_six_previously_contacted", () =>
  h.t(async () => {
    const rows = await legacy();
    assert.equal(rows.length, 6);
    rows.forEach((r, i) => {
      const [name, phone, email] = EXPECTED[i];
      assert.equal(r.business_name, name);
      assert.equal(r.phone, phone);
      assert.equal(r.email, email);
      assert.equal(r.city, "Pune");
      assert.equal(r.status, "previously_contacted");
      assert.equal(r.acts, 1, `${name}: one legacy_contacted activity`);
    });
    const acts = await q(
      "owner",
      `select p.source_ref, a.channel, a.created_by, a.note from public.prospect_activities a
         join public.prospects p on p.id = a.prospect_id where a.kind = 'legacy_contacted' order by p.source_ref::int`,
    );
    assert.deepEqual(
      acts.map((a) => a.channel),
      EXPECTED.map((e) => e[3]),
    );
    assert.ok(
      acts.every(
        (a) =>
          a.created_by === null &&
          a.note === "Imported from old-contacted-leads.csv",
      ),
    );
  }));

test("seed_is_idempotent", async () => {
  await h.apply(["seed/legacy_contacted_prospects.sql"]);
  await h.apply(["seed/legacy_contacted_prospects.sql"]);
  await h.t(async () => {
    const rows = await legacy();
    assert.equal(rows.length, 6);
    assert.ok(
      rows.every((r) => r.acts === 1 && r.status === "previously_contacted"),
    );
    assert.equal(
      (
        await q(
          "owner",
          `select count(*)::int c from public.prospect_activities`,
        )
      )[0].c,
      6,
    );
  });
});

test("seed_keys_are_normalized", () =>
  h.t(async () => {
    const rows = await legacy();
    assert.ok(
      rows.every((r) => r.phone_key !== null),
      "all 6 have a phone key",
    );
    assert.equal(
      rows.filter((r) => r.email_key !== null).length,
      2,
      "exactly 2 have an email key",
    );
    assert.equal(rows[1].phone_key, "2067256888");
    assert.equal(rows[1].email_key, "info@kumarpacificmall.com");
    assert.equal(rows[5].email_key, "teethbythukral@gmail.com");
    assert.equal(
      rows[5].domain_key,
      null,
      "a Gmail address never yields a domain key",
    );
    assert.ok(
      rows.every((r) => r.domain_key === null),
      "no domain key for any legacy row (no website known)",
    );
  }));

test("punebest_has_no_domain_key", () =>
  h.t(async () => {
    const [r] = await q(
      "owner",
      `select business_name, website, domain_key from public.prospects where source = 'legacy_csv' and source_ref = '3'`,
    );
    assert.equal(
      r.business_name,
      "Punebestdentist.com, Dental Clinic, Kharadi",
    );
    assert.equal(r.website, null);
    assert.equal(r.domain_key, null);
  }));

test("seed_not_in_dnc", () =>
  h.t(async () => {
    assert.equal(
      (await q("owner", `select count(*)::int c from public.do_not_contact`))[0]
        .c,
      0,
    );
  }));

test("seed_blocks_recontact_as_duplicate", () =>
  h.t(async () => {
    const [old] = await q(
      "owner",
      `select id from public.prospects where source = 'legacy_csv' and source_ref = '1'`,
    );
    const [fresh] = await q(
      "admin",
      `insert into public.prospects(source, business_name, phone) values ('manual','Flavours again','+91 97647 53355') returning status, duplicate_of`,
    );
    assert.equal(fresh.status, "duplicate");
    assert.equal(fresh.duplicate_of, old.id);
    const [byMail] = await q(
      "worker",
      `insert into public.prospects(source, business_name, email) values ('serpapi','Teeth again',' TeethByThukral@Gmail.com ') returning status, duplicate_of`,
    );
    assert.equal(byMail.status, "duplicate");
  }));
