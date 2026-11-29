import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
];
const WORKED = [
  "contacted",
  "replied",
  "won",
  "lost",
  "previously_contacted",
  "do_not_contact",
];
const STATUSES = [
  "new",
  "reviewed",
  "shortlisted",
  "contacted",
  "replied",
  "won",
  "lost",
  "previously_contacted",
  "archived",
  "duplicate",
  "do_not_contact",
];
// Small pools so that rows collide all the time.
const PHONES = [
  null,
  "9000000001",
  "+91 90000 00002",
  "9000000003",
  "09000000004",
  "9000000005",
];
const EMAILS = [
  null,
  "a@x.example",
  "B@x.example",
  "c@x.example",
  " d@x.example ",
  "e@x.example",
];
const SITES = [
  null,
  "https://s1.example",
  "http://www.s2.example/x",
  "https://s3.example",
  "N/A",
  "https://fb.me/s4",
];

let h;
before(async () => {
  h = await setup(FILES);
});

// mulberry32: a fixed seed gives the same run every time
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MATCH = `((a.phone_key is not null and a.phone_key = b.phone_key)
  or (a.email_key is not null and a.email_key = b.email_key)
  or (a.domain_key is not null and a.domain_key = b.domain_key))`;

async function violations() {
  const worked = WORKED.map((s) => `'${s}'`).join(",");
  const out = [];
  const run = async (name, sql) => {
    const r = (await h.db.query(sql)).rows;
    if (r.length) out.push(`${name}: ${JSON.stringify(r.slice(0, 3))}`);
  };
  await run(
    "a new row matches a worked or do_not_contact row",
    `select a.id as new_row, b.id as other, b.status from public.prospects a join public.prospects b on b.id <> a.id
      where a.status = 'new' and b.status in (${worked}) and ${MATCH}`,
  );
  await run(
    "a row is its own original",
    `select id from public.prospects where duplicate_of = id`,
  );
  await run(
    "duplicate_of set on a row that is not a duplicate, or missing on a duplicate",
    `select id, status, duplicate_of from public.prospects where (status = 'duplicate') <> (duplicate_of is not null)`,
  );
  await run(
    "duplicate_of points at a duplicate",
    `select p.id, p.duplicate_of from public.prospects p join public.prospects o on o.id = p.duplicate_of where o.status = 'duplicate'`,
  );
  return out;
}

for (const seed of [20261129, 7, 424242]) {
  test(`random operations keep the duplicate invariants (seed ${seed})`, () =>
    h.t(async () => {
      const rand = rng(seed);
      const pick = (xs) => xs[Math.floor(rand() * xs.length)];
      const log = [];
      const ids = [];
      const stats = { ok: 0, refused: 0 };
      const seen = { d: 0, n: 0 };
      for (let step = 1; step <= 350; step++) {
        const r = rand();
        let desc;
        let res;
        if (r < 0.3 || ids.length < 4) {
          const o = [pick(PHONES), pick(EMAILS), pick(SITES)];
          desc = `insert ${JSON.stringify(o)}`;
          res = await h.tryAs(
            "admin",
            `insert into public.prospects(source, business_name, phone, email, website) values ('manual','R',$1,$2,$3) returning id`,
            o,
          );
          if (res.ok) ids.push(res.rows[0].id);
        } else if (r < 0.58) {
          const id = pick(ids);
          const st = pick(STATUSES);
          desc = `status ${id} -> ${st}`;
          res = await h.tryAs(
            "admin",
            `update public.prospects set status = $2 where id = $1`,
            [id, st],
          );
        } else if (r < 0.88) {
          const id = pick(ids);
          const col = pick(["phone", "email", "website"]);
          const v = pick(
            col === "phone" ? PHONES : col === "email" ? EMAILS : SITES,
          );
          desc = `details ${id} ${col} = ${JSON.stringify(v)}`;
          res = await h.tryAs(
            "admin",
            `update public.prospects set ${col} = $2 where id = $1`,
            [id, v],
          );
        } else {
          const id = pick(ids);
          desc = `refuse ${id}`;
          res = await h.tryAs(
            "admin",
            `select public.lh_mark_do_not_contact($1)`,
            [id],
          );
        }
        log.push(`${step}: ${desc} ${res.ok ? "ok" : "refused"}`);
        if (res.ok) stats.ok++;
        else stats.refused++;
        const c = (
          await h.db.query(
            `select count(*) filter (where status = 'duplicate')::int d, count(*) filter (where status = 'do_not_contact')::int n from public.prospects`,
          )
        ).rows[0];
        seen.d = Math.max(seen.d, c.d);
        seen.n = Math.max(seen.n, c.n);
        const bad = await violations();
        assert.deepEqual(
          bad,
          [],
          `after step ${step} (${desc}); last steps:\n${log.slice(-8).join("\n")}`,
        );
      }
      assert.ok(
        stats.ok > 150,
        `enough operations succeeded: ${JSON.stringify(stats)}`,
      );
      assert.ok(
        seen.d >= 3,
        `duplicates were exercised (most at once: ${seen.d})`,
      );
      assert.ok(
        seen.n >= 1,
        `refusals were exercised (most at once: ${seen.n})`,
      );
    }));
}
