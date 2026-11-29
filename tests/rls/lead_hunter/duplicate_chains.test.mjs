import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
];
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
      o.name ?? `Chain ${n}`,
      "phone" in o ? o.phone : `95000${String(n).padStart(5, "0")}`,
      "email" in o ? o.email : `c${n}@chain${n}.example`,
      "website" in o ? o.website : `https://chain${n}.example/`,
    ],
  );
  return r;
}
const get = async (id) =>
  (await q("owner", `select * from public.prospects where id = $1`, [id]))[0];
const state = async (id) => {
  const r = await get(id);
  return [r.status, r.duplicate_of];
};
const setStatus = (id, st) =>
  q("admin", `update public.prospects set status = $2 where id = $1`, [id, st]);
const upd = (id, set) =>
  q("admin", `update public.prospects set ${set} where id = $1`, [id]);
const listRows = () =>
  q("owner", `select value_type, value from public.do_not_contact order by id`);

test("a_row_is_never_its_own_original", () =>
  h.t(async () => {
    const a = await ins("admin", { website: null });
    const b = await ins("admin", {
      phone: a.phone_key,
      email: "b-own@chain.example",
      website: null,
    });
    assert.deepEqual([b.status, b.duplicate_of], ["duplicate", a.id]);
    await setStatus(b.id, "contacted"); // a is now a duplicate of b
    assert.deepEqual(await state(a.id), ["duplicate", b.id]);
    await setStatus(b.id, "new");
    await upd(b.id, `email = '${a.email_key}'`); // b now matches only a, whose original is b itself
    assert.deepEqual(
      await state(b.id),
      ["new", null],
      "b stays as it is, with no original",
    );
    assert.deepEqual(await state(a.id), ["duplicate", b.id]);
    assert.equal(
      (
        await q(
          "owner",
          `select count(*)::int c from public.prospects where duplicate_of = id`,
        )
      )[0].c,
      0,
    );
  }));

test("rows_follow_their_original_when_it_becomes_a_duplicate", () =>
  h.t(async () => {
    const y = await ins("admin");
    const a = await ins("admin");
    const b = await ins("admin", { phone: a.phone_key });
    const c = await ins("admin", { phone: a.phone_key });
    assert.deepEqual([b.duplicate_of, c.duplicate_of], [a.id, a.id]);
    // the original becomes a duplicate of y: its duplicates move to y
    await upd(a.id, `email = '${y.email_key}'`);
    assert.deepEqual(await state(a.id), ["duplicate", y.id]);
    for (const id of [b.id, c.id])
      assert.deepEqual(
        await state(id),
        ["duplicate", y.id],
        "follows the new original",
      );
    // and again when a worked row appears later and flags y
    const [w] = await q(
      "owner",
      `insert into public.prospects(source, business_name, phone, status) values ('legacy_csv','W',$1,'contacted') returning id`,
      [y.phone_key],
    );
    for (const id of [y.id, a.id, b.id, c.id]) {
      assert.deepEqual(
        await state(id),
        ["duplicate", w.id],
        `row ${id} points at the worked row`,
      );
    }
    const bad = await q(
      "owner",
      `select count(*)::int c from public.prospects p join public.prospects o on o.id = p.duplicate_of where o.status = 'duplicate' or p.duplicate_of = p.id`,
    );
    assert.equal(bad[0].c, 0);
  }));

test("a_new_row_matching_a_do_not_contact_row_is_a_duplicate_whichever_came_first", () =>
  h.t(async () => {
    const listed = await ins("admin", {
      email: "listed@refused.example",
      website: null,
    });
    await q("admin", `select public.lh_mark_do_not_contact($1)`, [listed.id]);
    const keys0 = await listRows();
    // an older new row that shares an (unlisted) agency email with a row that is blocked later
    const older = await ins("admin", {
      phone: null,
      email: "agency@shared.example",
      website: null,
    });
    const newerDnc = await ins("admin", {
      phone: listed.phone_key,
      email: "agency@shared.example",
      website: "https://agency-site.example",
    });
    assert.equal(newerDnc.status, "do_not_contact");
    assert.deepEqual(
      await state(older.id),
      ["duplicate", newerDnc.id],
      "older new row follows the later do_not_contact row",
    );
    // created afterwards, edited, or moved back to new: duplicates of the do_not_contact row too
    const after = await ins("admin", {
      phone: null,
      email: null,
      website: "https://agency-site.example/x",
    });
    assert.deepEqual(
      [after.status, after.duplicate_of],
      ["duplicate", newerDnc.id],
    );
    const edit = await ins("admin");
    await upd(edit.id, `email = 'AGENCY@shared.example'`);
    assert.deepEqual(await state(edit.id), ["duplicate", newerDnc.id]);
    const re = await ins("admin", { phone: null, email: null, website: null });
    await setStatus(re.id, "reviewed");
    await upd(re.id, `website = 'https://agency-site.example'`);
    assert.equal(
      (await get(re.id)).status,
      "reviewed",
      "reviewed rows are not flipped by an edit",
    );
    await setStatus(re.id, "new");
    assert.deepEqual(await state(re.id), ["duplicate", newerDnc.id]);
    assert.deepEqual(
      await listRows(),
      keys0,
      "no key was copied onto the list",
    );
  }));
