import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
];
const WORKED = ["contacted", "replied", "won", "lost", "previously_contacted"];
let h;
before(async () => {
  h = await setup(FILES);
});

const q = async (actor, sql, params) => (await h.as(actor, sql, params)).rows;
let n = 0;
async function ins(actor, o = {}) {
  n += 1;
  const [r] = await q(
    actor,
    `insert into public.prospects(source, business_name, phone, email, website) values ('manual', $1, $2, $3, $4)
     returning id, status, duplicate_of, phone_key, email_key, domain_key`,
    [
      o.name ?? `Guard ${n}`,
      "phone" in o ? o.phone : `96000${String(n).padStart(5, "0")}`,
      "email" in o ? o.email : `g${n}@guard${n}.example`,
      "website" in o ? o.website : `https://guard${n}.example/`,
    ],
  );
  return r;
}
const get = async (id) =>
  (await q("owner", `select * from public.prospects where id = $1`, [id]))[0];
const setStatus = (id, st) =>
  q("admin", `update public.prospects set status = $2 where id = $1`, [id, st]);
const upd = (id, set) =>
  q("admin", `update public.prospects set ${set} where id = $1`, [id]);
// A worked row is made by an admin moving a prospect to a worked status (the way staff record contact).
async function worked(st, o = {}) {
  const w = await ins("admin", o);
  await setStatus(w.id, st);
  return w;
}

// ---------- 3. duplicates ----------
test("duplicate_row_never_becomes_new_when_its_details_change_or_empty", () =>
  h.t(async () => {
    const a = await ins("admin");
    const c = await ins("admin");
    const b = await ins("admin", {
      phone: a.phone_key,
      email: null,
      website: null,
    });
    assert.deepEqual([b.status, b.duplicate_of], ["duplicate", a.id]);
    for (const set of [
      `phone = '9601111111'`,
      `phone = null`,
      `email = 'other@other.example'`,
      `email = null`,
      `website = 'https://elsewhere.example'`,
      `website = null`,
      `phone = null, email = null, website = null`,
    ]) {
      await upd(b.id, set);
      const r = await get(b.id);
      assert.deepEqual([r.status, r.duplicate_of], ["duplicate", a.id], set);
    }
    // even when it now matches a different row, it stays exactly as it was
    await upd(b.id, `phone = '${c.phone_key}'`);
    const r = await get(b.id);
    assert.deepEqual([r.status, r.duplicate_of], ["duplicate", a.id]);
    assert.equal(r.phone_key, c.phone_key, "its keys still follow its details");
  }));

test("only_an_admin_moves_a_duplicate_out_and_duplicate_of_is_cleared", () =>
  h.t(async () => {
    const a = await ins("admin");
    const b = await ins("admin", { phone: a.phone_key });
    await setStatus(b.id, "reviewed");
    const r = await get(b.id);
    assert.deepEqual([r.status, r.duplicate_of], ["reviewed", null]);
    const c = await ins("admin", { phone: a.phone_key });
    await setStatus(c.id, "new");
    assert.deepEqual(
      [(await get(c.id)).status, (await get(c.id)).duplicate_of],
      ["new", null],
      "matches only a new row: admin may set new",
    );
    // the worker cannot move a duplicate anywhere
    const d = await ins("admin", { phone: a.phone_key });
    const w = await q(
      "worker",
      `update public.prospects set score = 1 where id = $1 returning status`,
      [d.id],
    );
    assert.equal(w[0].status, "duplicate");
    const bad = await h.tryAs(
      "worker",
      `update public.prospects set status = 'new' where id = ${d.id}`,
    );
    assert.match(bad.error, /permission denied/);
  }));

for (const st of WORKED) {
  test(`new_row_matching_a_${st}_row_is_a_duplicate_whichever_came_first (${st})`, () =>
    h.t(async () => {
      // worked row first, new row after
      const w1 = await worked(st);
      const after = await ins("admin", { phone: w1.phone_key });
      assert.deepEqual(
        [after.status, after.duplicate_of],
        ["duplicate", w1.id],
        "created after",
      );

      // new row first, then the other row becomes worked
      const early = await ins("admin");
      const w2 = await ins("admin", {
        phone: null,
        email: early.email_key,
        website: null,
      });
      assert.equal(
        w2.duplicate_of,
        early.id,
        "w2 starts as a duplicate of early",
      );
      await setStatus(w2.id, "new");
      await setStatus(w2.id, st);
      const flipped = await get(early.id);
      assert.deepEqual(
        [flipped.status, flipped.duplicate_of],
        ["duplicate", w2.id],
        "a status change to worked flags older new rows",
      );

      // new row first, worked row inserted afterwards (owner insert, like the legacy seed)
      const early2 = await ins("admin");
      const [w3] = await q(
        "owner",
        `insert into public.prospects(source, business_name, phone, status) values ('legacy_csv','Late worked',$1,$2) returning id`,
        [early2.phone_key, st],
      );
      const flipped2 = await get(early2.id);
      assert.deepEqual(
        [flipped2.status, flipped2.duplicate_of],
        ["duplicate", w3.id],
        "inserting a worked row flags older new rows",
      );

      // a new row's details change to match a worked row (older and newer one)
      const edit = await ins("admin");
      const w4 = await worked(st);
      await upd(
        edit.id,
        `website = '${w4.domain_key ? "https://" + w4.domain_key : ""}'`,
      );
      assert.deepEqual(
        [(await get(edit.id)).status, (await get(edit.id)).duplicate_of],
        ["duplicate", w4.id],
        "edit to match a newer worked row",
      );
      const w5 = await worked(st);
      const edit2 = await ins("admin");
      await upd(edit2.id, `email = '${w5.email_key}'`);
      assert.deepEqual(
        [(await get(edit2.id)).status, (await get(edit2.id)).duplicate_of],
        ["duplicate", w5.id],
        "edit to match an older worked row",
      );

      // an admin sets a duplicate back to new while it still matches a worked row: it is a duplicate again
      const w6 = await worked(st);
      const d = await ins("admin", { phone: w6.phone_key });
      await setStatus(d.id, "reviewed");
      await setStatus(d.id, "new");
      assert.deepEqual(
        [(await get(d.id)).status, (await get(d.id)).duplicate_of],
        ["duplicate", w6.id],
        "new + worked match = duplicate",
      );
    }));
}

test("rows in other statuses are not flipped, and the original is the worked row", () =>
  h.t(async () => {
    const a = await ins("admin");
    const reviewed = await ins("admin", { phone: a.phone_key });
    await setStatus(reviewed.id, "reviewed");
    const shortlisted = await ins("admin", { phone: a.phone_key });
    await setStatus(shortlisted.id, "shortlisted");
    await setStatus(a.id, "contacted");
    assert.equal((await get(reviewed.id)).status, "reviewed");
    assert.equal((await get(shortlisted.id)).status, "shortlisted");
    // a chain: a new row matching both the worked row and a duplicate of it points at the worked row
    const dup = await ins("admin", { phone: a.phone_key });
    const c = await ins("admin", {
      phone: null,
      email: dup.email_key,
      website: null,
    });
    assert.deepEqual([dup.status, dup.duplicate_of], ["duplicate", a.id]);
    assert.deepEqual([c.status, c.duplicate_of], ["duplicate", a.id]);
  }));

// ---------- 4. one phone number ----------
const BAD_PHONES = [
  "98765 43210 / 98765 43211",
  "98765 43210, 98765 43211",
  "98765 43210; 98765 43211",
  "9876543210/11",
  "+91 98765 43210 ,",
  "123456789012345",
];
test("phone_field_must_hold_one_number_on_insert_and_update", () =>
  h.t(async () => {
    for (const actor of ["admin", "worker"]) {
      for (const p of BAD_PHONES) {
        const r = await h.tryAs(
          actor,
          `insert into public.prospects(source, business_name, phone) values ('manual','x','${p}')`,
        );
        assert.equal(r.ok, false, `${actor} insert ${p}`);
        assert.match(
          r.error,
          /phone must be one number/,
          `${actor} insert ${p}`,
        );
      }
    }
    const a = await ins("admin");
    for (const p of BAD_PHONES) {
      const r = await h.tryAs(
        "admin",
        `update public.prospects set phone = '${p}' where id = ${a.id}`,
      );
      assert.match(r.error, /phone must be one number/, `update ${p}`);
      const w = await h.tryAs(
        "worker",
        `update public.prospects set phone = '${p}' where id = ${a.id}`,
      );
      assert.match(w.error, /phone must be one number/, `worker update ${p}`);
    }
    for (const p of [
      "+91 98765 43210",
      "098765-43210",
      "(020) 6725 6888",
      "+919876543210",
      "+91 (98765) 43210",
      "9876543210",
      "0919876543210",
    ]) {
      const r = await h.tryAs(
        "admin",
        `insert into public.prospects(source, business_name, phone) values ('manual','ok','${p}')`,
      );
      assert.equal(r.ok, true, `${p}: ${r.error}`);
    }
    // at most 13 digits: 13 passes, 14 does not
    assert.equal(
      (
        await h.tryAs(
          "admin",
          `insert into public.prospects(source, business_name, phone) values ('manual','d13','1234567890123')`,
        )
      ).ok,
      true,
    );
    assert.match(
      (
        await h.tryAs(
          "admin",
          `insert into public.prospects(source, business_name, phone) values ('manual','d14','12345678901234')`,
        )
      ).error,
      /phone must be one number/,
    );
    // status-only updates on a row are not blocked by its phone
    assert.equal(
      (
        await h.tryAs(
          "admin",
          `update public.prospects set status = 'reviewed' where id = ${a.id}`,
        )
      ).ok,
      true,
    );
  }));

test("lh_is_do_not_contact_rejects_more_than_one_number", () =>
  h.t(async () => {
    for (const actor of ["admin", "superadmin", "worker"]) {
      for (const p of BAD_PHONES) {
        const r = await h.tryAs(
          actor,
          `select public.lh_is_do_not_contact('${p}', null, null)`,
        );
        assert.equal(r.ok, false, `${actor} ${p}`);
        assert.match(r.error, /phone must be one number/, `${actor} ${p}`);
      }
      assert.equal(
        (
          await h.tryAs(
            actor,
            `select public.lh_is_do_not_contact('+91 98765 43210', null, null)`,
          )
        ).ok,
        true,
      );
      assert.equal(
        (
          await h.tryAs(
            actor,
            `select public.lh_is_do_not_contact(null, null, null)`,
          )
        ).ok,
        true,
      );
    }
  }));

// ---------- 2 and 5 on prospects ----------
test("junk_website_gives_no_key_and_no_duplicate", () =>
  h.t(async () => {
    const a = await ins("admin", { website: "N/A" });
    const b = await ins("admin", { website: "N/A" });
    const c = await ins("admin", { website: "-" });
    const d = await ins("admin", { website: "none" });
    for (const r of [a, b, c, d]) {
      assert.equal(r.domain_key, null);
      assert.equal(r.status, "new");
    }
    const f = await ins("admin", { website: "https://fb.me/shop" });
    const g = await ins("admin", { website: "https://fb.me/shop" });
    assert.deepEqual([f.domain_key, g.status], [null, "new"]);
  }));

test("invisible_characters_around_email_and_website_still_match_the_list", () =>
  h.t(async () => {
    const a = await ins("admin", {
      phone: null,
      email: "Own@Refused.example",
      website: "https://www.refused.example/x",
    });
    await q("admin", `select public.lh_mark_do_not_contact($1)`, [a.id]);
    const b = await ins("admin", {
      phone: null,
      email: " ​own@refused.example﻿",
      website: null,
    });
    assert.equal(b.status, "do_not_contact");
    const c = await ins("admin", {
      phone: null,
      email: null,
      website: "​ http://refused.example⁠",
    });
    assert.equal(c.status, "do_not_contact");
    assert.equal(
      (
        await q(
          "admin",
          `select public.lh_is_do_not_contact(null, E'\\u200b own@refused.example\\u00a0', null) as v`,
        )
      )[0].v,
      true,
    );
  }));
