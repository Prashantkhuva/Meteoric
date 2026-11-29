import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
];
let h;
before(async () => {
  h = await setup(FILES);
});

const q = async (actor, sql, params) => (await h.as(actor, sql, params)).rows;
let n = 0;
// Insert a prospect as `actor`; every field defaults to a value no other prospect uses.
async function ins(actor, o = {}) {
  n += 1;
  const name = o.name ?? `Biz ${n}`;
  const phone = "phone" in o ? o.phone : `98000${String(n).padStart(5, "0")}`;
  const email = "email" in o ? o.email : `biz${n}@unique${n}.example`;
  const website = "website" in o ? o.website : `https://unique${n}.example/`;
  const [r] = await q(
    actor,
    `insert into public.prospects(source, business_name, phone, email, website) values ('manual', $1, $2, $3, $4)
     returning id, status, duplicate_of, phone_key, email_key, domain_key`,
    [name, phone, email, website],
  );
  return r;
}
const mark = async (actor, id) =>
  (await q(actor, `select public.lh_mark_do_not_contact($1) as r`, [id]))[0].r;
const list = async () =>
  await q(
    "owner",
    `select value_type, value from public.do_not_contact order by id`,
  );
const get = async (id) =>
  (await q("owner", `select * from public.prospects where id = $1`, [id]))[0];

test("dnc_matches_phone_variants", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: "+91 98765 43210",
      email: null,
      website: null,
    });
    await mark("admin", a.id);
    assert.deepEqual(await list(), [
      { value_type: "phone", value: "9876543210" },
    ]);
    const b = await ins("admin", {
      phone: "098765-43210",
      email: null,
      website: null,
    });
    assert.equal(b.status, "do_not_contact");
    const c = await ins("admin", { phone: "91 9876543210" });
    assert.equal(c.status, "do_not_contact");
  }));

test("dnc_matches_email_and_domain", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: null,
      email: "A@B.com",
      website: "https://www.shop.in/x",
    });
    await mark("admin", a.id);
    assert.equal(
      (await ins("admin", { phone: null, email: " a@b.com ", website: null }))
        .status,
      "do_not_contact",
    );
    assert.equal(
      (
        await ins("admin", {
          phone: null,
          email: null,
          website: "http://shop.in",
        })
      ).status,
      "do_not_contact",
    );
    assert.equal((await ins("admin")).status, "new");
  }));

test("shared_host_does_not_block_other_business", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: "9111111111",
      email: null,
      website: "https://facebook.com/a",
    });
    assert.equal(a.domain_key, null);
    await mark("admin", a.id);
    assert.deepEqual(await list(), [
      { value_type: "phone", value: "9111111111" },
    ]);
    const b = await ins("admin", { website: "https://facebook.com/b" });
    assert.equal(b.status, "new");
    assert.equal(b.duplicate_of, null);
    const c = await ins("admin", { website: "https://facebook.com/a" });
    assert.equal(c.status, "new");
  }));

test("matched_prospect_contacts_not_copied", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: "9222222222",
      email: null,
      website: null,
    });
    await mark("admin", a.id);
    const b = await ins("admin", {
      phone: "9222222222",
      email: "agency@x.example",
      website: "https://agency.example",
    });
    assert.equal(b.status, "do_not_contact");
    assert.equal(b.duplicate_of, null);
    assert.deepEqual(await list(), [
      { value_type: "phone", value: "9222222222" },
    ]);
  }));

test("staff_cannot_set_dnc_directly", () =>
  h.t(async () => {
    const x = await ins("admin");
    const bad = await h.tryAs(
      "admin",
      `update public.prospects set status = 'do_not_contact' where id = ${x.id}`,
    );
    assert.equal(bad.ok, false);
    assert.match(bad.error, /lh_mark_do_not_contact/);
    assert.deepEqual(await list(), []);
    const bad2 = await h.tryAs(
      "owner",
      `insert into public.prospects(source, business_name, phone, status) values ('manual','x','9333333333','do_not_contact')`,
    );
    assert.match(bad2.error, /lh_mark_do_not_contact/);
    // already listed keys: setting the same status is just the auto-block
    const l = await ins("admin");
    await mark("admin", l.id);
    const dup = await ins("admin", {
      phone: l.phone_key,
      email: null,
      website: null,
    });
    assert.equal(dup.status, "do_not_contact");
    const ok = await h.tryAs(
      "admin",
      `update public.prospects set status = 'do_not_contact' where id = ${dup.id}`,
    );
    assert.equal(ok.ok, true);
    // the only way keys enter the list
    const before = (await list()).length;
    const r = await mark("admin", x.id);
    assert.equal(r.keys_added, 3);
    assert.equal((await list()).length, before + 3);
    assert.equal((await get(x.id)).status, "do_not_contact");
    // keyless prospect cannot be marked
    const k = await ins("admin", { phone: null, email: null, website: null });
    const e = await h.tryAs(
      "admin",
      `select public.lh_mark_do_not_contact(${k.id})`,
    );
    assert.match(e.error, /no phone, email or website domain/);
  }));

test("dnc_propagates_to_existing_prospects", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: "9444444444",
      email: "own@a.example",
      website: null,
    });
    const b = await ins("admin", {
      phone: "9444444444",
      email: "agency@b.example",
      website: null,
    });
    assert.equal(b.status, "duplicate");
    const c = await ins("admin");
    await mark("admin", a.id);
    assert.equal((await get(a.id)).status, "do_not_contact");
    const b2 = await get(b.id);
    assert.equal(b2.status, "do_not_contact");
    assert.equal(b2.duplicate_of, null);
    assert.equal((await get(c.id)).status, "new");
    assert.deepEqual(
      (await list()).map((r) => r.value_type).sort(),
      ["email", "phone"],
      "only the marked prospect's keys were added",
    );
  }));

test("update_to_refused_phone_is_blocked", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: "9555555555",
      email: "r@refused.example",
      website: "https://refused.example",
    });
    await mark("admin", a.id);
    const [n1, n2, n3] = [
      await ins("admin"),
      await ins("admin"),
      await ins("admin"),
    ];
    await q(
      "admin",
      `update public.prospects set phone = '+91 95555 55555' where id = $1`,
      [n1.id],
    );
    await q(
      "admin",
      `update public.prospects set email = 'R@Refused.example' where id = $1`,
      [n2.id],
    );
    await q(
      "admin",
      `update public.prospects set website = 'http://www.refused.example/x' where id = $1`,
      [n3.id],
    );
    for (const p of [n1, n2, n3])
      assert.equal((await get(p.id)).status, "do_not_contact");
  }));

test("update_to_known_phone_becomes_duplicate", () =>
  h.t(async () => {
    const a = await ins("admin", { phone: "9666666666" });
    const b = await ins("admin");
    await q(
      "admin",
      `update public.prospects set phone = '9666666666' where id = $1`,
      [b.id],
    );
    let row = await get(b.id);
    assert.equal(row.status, "duplicate");
    assert.equal(row.duplicate_of, a.id);
    await q(
      "admin",
      `update public.prospects set phone = '9666666699' where id = $1`,
      [b.id],
    );
    row = await get(b.id);
    assert.equal(
      row.status,
      "duplicate",
      "a duplicate never becomes new by itself",
    );
    assert.equal(row.duplicate_of, a.id);
    await q(
      "admin",
      `update public.prospects set status = 'reviewed' where id = $1`,
      [b.id],
    );
    row = await get(b.id);
    assert.equal(row.status, "reviewed", "only an admin moves it out");
    assert.equal(row.duplicate_of, null);
    const c = await ins("admin");
    await q(
      "admin",
      `update public.prospects set status = 'shortlisted' where id = $1`,
      [c.id],
    );
    await q(
      "admin",
      `update public.prospects set phone = '9666666666' where id = $1`,
      [c.id],
    );
    row = await get(c.id);
    assert.equal(row.status, "shortlisted");
    assert.equal(row.duplicate_of, null);
  }));

test("duplicate_matches_duplicate_rows_and_points_to_original", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: "9777777777",
      email: "ea@x.example",
      website: null,
    });
    const b = await ins("admin", {
      phone: "9777777777",
      email: "eb@x.example",
      website: null,
    });
    assert.equal(b.duplicate_of, a.id);
    const c = await ins("admin", { email: "eb@x.example", website: null });
    assert.equal(c.status, "duplicate");
    assert.equal(
      c.duplicate_of,
      a.id,
      "points at the original, not at the duplicate b",
    );
    const d = await ins("admin");
    await q(
      "admin",
      `update public.prospects set email = 'eb@x.example' where id = $1`,
      [d.id],
    );
    const d2 = await get(d.id);
    assert.equal(d2.status, "duplicate");
    assert.equal(d2.duplicate_of, a.id);
  }));

test("duplicate_of_cleared_when_status_leaves_duplicate", () =>
  h.t(async () => {
    for (const st of ["new", "reviewed", "shortlisted", "archived"]) {
      const a = await ins("admin");
      const b = await ins("admin", { phone: a.phone_key });
      assert.equal(b.duplicate_of, a.id);
      await q(
        "admin",
        `update public.prospects set status = '${st}' where id = $1`,
        [b.id],
      );
      const row = await get(b.id);
      assert.equal(row.status, st);
      assert.equal(
        row.duplicate_of,
        null,
        `duplicate_of cleared when status becomes ${st}`,
      );
    }
    const a = await ins("admin");
    const b = await ins("admin", { phone: a.phone_key });
    await q(
      "admin",
      `update public.prospects set notes = 'n', status = 'duplicate' where id = $1`,
      [b.id],
    );
    assert.equal(
      (await get(b.id)).duplicate_of,
      a.id,
      "stays set while it remains a duplicate",
    );
  }));

test("refused_prospect_contacts_frozen", () =>
  h.t(async () => {
    const a = await ins("admin");
    await mark("admin", a.id);
    for (const actor of ["admin", "owner"]) {
      for (const col of [
        "phone = '9000000001'",
        "email = 'new@x.example'",
        "website = 'https://new.example'",
      ]) {
        const r = await h.tryAs(
          actor,
          `update public.prospects set ${col} where id = ${a.id}`,
        );
        assert.equal(r.ok, false, `${actor}: ${col}`);
        assert.match(r.error, /frozen/, `${actor}: ${col}`);
      }
    }
  }));

test("dnc_status_cannot_be_reverted", () =>
  h.t(async () => {
    const a = await ins("admin");
    await mark("admin", a.id);
    for (const actor of ["admin", "owner"]) {
      const r = await h.tryAs(
        actor,
        `update public.prospects set status = 'new' where id = ${a.id}`,
      );
      assert.equal(r.ok, false, actor);
      assert.match(r.error, /cannot change/, actor);
    }
    assert.equal((await get(a.id)).status, "do_not_contact");
  }));

test("dnc_is_immutable_for_every_role", () =>
  h.t(async () => {
    const a = await ins("admin");
    await mark("admin", a.id);
    const before = await list();
    const attacks = [
      `update public.do_not_contact set reason = 'x'`,
      `delete from public.do_not_contact`,
      `truncate public.do_not_contact`,
      `insert into public.do_not_contact(value_type, value) values ('phone', '${a.phone_key}') on conflict (value_type, value) do update set reason = 'x'`,
    ];
    for (const actor of ["admin", "superadmin", "owner", "service"]) {
      for (const s of attacks) {
        const r = await h.tryAs(actor, s);
        assert.equal(r.ok, false, `${actor}: ${s}`);
      }
    }
    for (const s of attacks) {
      const r = await h.tryAs("owner", s);
      assert.match(r.error, /permanent/, `owner: ${s}`);
    }
    // deleting the source prospect (owner only; nobody else holds delete) leaves the list intact
    const nonOwner = await h.tryAs(
      "admin",
      `delete from public.prospects where id = ${a.id}`,
    );
    assert.match(nonOwner.error, /permission denied/);
    await q("owner", `delete from public.prospects where id = $1`, [a.id]);
    assert.deepEqual(await list(), before);
  }));

test("dnc_direct_insert_is_denied", () =>
  h.t(async () => {
    for (const actor of ["admin", "superadmin"]) {
      const r = await h.tryAs(
        actor,
        `insert into public.do_not_contact(value_type, value) values ('phone', '9876543210')`,
      );
      assert.equal(r.ok, false, actor);
      assert.match(r.error, /permission denied/);
    }
  }));

test("dnc_function_and_table_access_matrix", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: "9888888888",
      email: null,
      website: null,
    });
    await mark("admin", a.id);
    for (const actor of ["anon", "service"]) {
      assert.match(
        (await h.tryAs(actor, `select count(*) from public.do_not_contact`))
          .error,
        /permission denied for table/,
      );
    }
    assert.match(
      (await h.tryAs("anon", `select public.lh_mark_do_not_contact(1)`)).error,
      /permission denied for function/,
    );
    assert.match(
      (
        await h.tryAs(
          "anon",
          `select public.lh_is_do_not_contact('9888888888', null, null)`,
        )
      ).error,
      /permission denied for function/,
    );
    for (const actor of ["norole", "speaker"]) {
      assert.equal(
        (await q(actor, `select count(*)::int c from public.do_not_contact`))[0]
          .c,
        0,
        actor,
      );
      const m = await h.tryAs(
        actor,
        `select public.lh_mark_do_not_contact(${a.id})`,
      );
      assert.match(m.error, /forbidden/, actor);
      const i = await h.tryAs(
        actor,
        `select public.lh_is_do_not_contact('9888888888', null, null)`,
      );
      assert.match(i.error, /forbidden/, actor);
    }
    for (const actor of ["admin", "superadmin"]) {
      assert.equal(
        (await q(actor, `select count(*)::int c from public.do_not_contact`))[0]
          .c,
        1,
        actor,
      );
      assert.equal(
        (
          await q(
            actor,
            `select public.lh_is_do_not_contact('+91 98888 88888', null, null) as v`,
          )
        )[0].v,
        true,
        actor,
      );
      assert.equal(
        (
          await q(
            actor,
            `select public.lh_is_do_not_contact('9000000000', 'x@y.example', 'https://facebook.com/z') as v`,
          )
        )[0].v,
        false,
        actor,
      );
    }
    for (const actor of ["admin", "superadmin"]) {
      const x = await ins(actor);
      assert.equal((await mark(actor, x.id)).keys_added, 3, actor);
    }
    const fns = await q(
      "owner",
      `select p.oid::regprocedure::text as sig, p.proacl is null as noacl,
              (select count(*)::int from aclexplode(coalesce(p.proacl, '{}')) a where a.grantee = 0) as pub
         from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
        where ns.nspname = 'public' and p.proname like 'lh\\_%'`,
    );
    assert.ok(fns.length >= 9, "all lh_ functions seen");
    for (const f of fns) {
      assert.equal(f.noacl, false, `${f.sig} has an explicit ACL`);
      assert.equal(f.pub, 0, `${f.sig} not executable by PUBLIC`);
      for (const role of ["anon", "service_role"]) {
        const r = await q(
          "owner",
          `select has_function_privilege($1, $2, 'execute') as v`,
          [role, f.sig],
        );
        assert.equal(r[0].v, false, `${role} execute ${f.sig}`);
      }
    }
    for (const p of ["select", "insert", "update", "delete", "truncate"]) {
      for (const role of ["anon", "service_role"]) {
        const r = await q(
          "owner",
          `select has_table_privilege($1, 'public.do_not_contact', $2) as v`,
          [role, p],
        );
        assert.equal(r[0].v, false, `${role} ${p} on do_not_contact`);
      }
    }
  }));

test("dnc_check_constraints_reject_unnormalized", () =>
  h.t(async () => {
    const ins1 = (t, v) =>
      h.tryAs(
        "owner",
        `insert into public.do_not_contact(value_type, value) values ('${t}', '${v}')`,
      );
    for (const [t, v] of [
      ["phone", "+91 98765 43210"],
      ["phone", "12345"],
      ["email", "A@B.com"],
      ["email", "no-at-sign"],
      ["domain", "www.shop.in"],
      ["domain", "facebook.com"],
      ["domain", "Shop.in"],
    ]) {
      const r = await ins1(t, v);
      assert.equal(r.ok, false, `${t} ${v}`);
      assert.match(r.error, /violates check constraint/, `${t} ${v}`);
    }
    for (const [t, v] of [
      ["phone", "9876543210"],
      ["email", "a@b.com"],
      ["domain", "shop.in"],
    ]) {
      assert.equal((await ins1(t, v)).ok, true, `${t} ${v}`);
    }
  }));

test("legacy_match_is_duplicate_not_dnc", () =>
  h.t(async () => {
    const [old] = await q(
      "owner",
      `insert into public.prospects(source, business_name, phone, status) values ('legacy_csv','Old Co','+91 97647 53355','previously_contacted') returning id, status`,
    );
    assert.equal(old.status, "previously_contacted");
    const fresh = await ins("admin", { phone: "9764753355" });
    assert.equal(fresh.status, "duplicate");
    assert.equal(fresh.duplicate_of, old.id);
    assert.deepEqual(await list(), []);
  }));
