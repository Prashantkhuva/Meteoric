import { test, before } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./harness.mjs";

// Draft 07 (public.lh_change_prospect_stage), tested on PGlite with the Phase 1 files. Nothing is applied anywhere.
const FILES = [
  "01_normalization.sql",
  "02_core_tables.sql",
  "03_do_not_contact.sql",
  "04_worker_role.sql",
  "07_change_prospect_stage.sql",
];

let h;
before(async () => {
  h = await setup(FILES);
});

async function insertAs(status, name) {
  const [row] = (
    await h.db.query(
      `insert into public.prospects(source, business_name, phone, status) values ('manual', $1, $2, $3) returning id`,
      [name, `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`, status],
    )
  ).rows;
  return row.id;
}

const move = (actor, id, target, note = "Stage: x -> y") =>
  h.tryAs(actor, `select public.lh_change_prospect_stage($1, $2, $3)`, [id, target, note]);

async function statusOf(id) {
  return (await h.db.query(`select status from public.prospects where id = $1`, [id])).rows[0].status;
}

test("an admin moves a new prospect to contacted, and one status_change activity is written by that admin", () =>
  h.t(async () => {
    const id = await insertAs("new", "Move Me");
    const res = await move("admin", id, "contacted", "Stage: Discovered -> Contacted");
    assert.equal(res.ok, true, res.error);
    assert.equal(await statusOf(id), "contacted");
    const acts = (
      await h.db.query(
        `select kind, note, created_by::text from public.prospect_activities where prospect_id = $1`,
        [id],
      )
    ).rows;
    assert.deepEqual(acts, [
      { kind: "status_change", note: "Stage: Discovered -> Contacted", created_by: "00000000-0000-0000-0000-0000000000d4" },
    ]);
  }));

test("a superadmin can move a prospect too", () =>
  h.t(async () => {
    const id = await insertAs("contacted", "Super Move");
    const res = await move("superadmin", id, "replied");
    assert.equal(res.ok, true, res.error);
    assert.equal(await statusOf(id), "replied");
  }));

test("previously_contacted and archived rows cannot be changed", () =>
  h.t(async () => {
    for (const status of ["previously_contacted", "archived"]) {
      const id = await insertAs(status, `Read only ${status}`);
      const res = await move("admin", id, "contacted");
      assert.equal(res.ok, false, `${status} must be refused`);
      assert.match(res.error, /read-only/);
      assert.equal(await statusOf(id), status, `${status} unchanged`);
    }
  }));

test("a do_not_contact row cannot be changed; it is refused first by lh_mark_do_not_contact", () =>
  h.t(async () => {
    const id = await insertAs("new", "To Refuse");
    const marked = await h.tryAs("admin", `select public.lh_mark_do_not_contact($1)`, [id]);
    assert.equal(marked.ok, true, marked.error);
    const res = await move("admin", id, "contacted");
    assert.equal(res.ok, false);
    assert.match(res.error, /read-only/);
    assert.equal(await statusOf(id), "do_not_contact");
  }));

test("a status outside the six funnel statuses is refused", () =>
  h.t(async () => {
    const id = await insertAs("new", "Unknown Target");
    const res = await move("admin", id, "demo");
    assert.equal(res.ok, false);
    assert.match(res.error, /unknown target status: demo/);
  }));

test("moving to the status the row already has is refused", () =>
  h.t(async () => {
    const id = await insertAs("contacted", "Same Stage");
    const res = await move("admin", id, "contacted");
    assert.equal(res.ok, false);
    assert.match(res.error, /already at this stage/);
  }));

test("a speaker cannot see or change the prospect (RLS), so the function finds nothing", () =>
  h.t(async () => {
    const id = await insertAs("new", "Speaker Try");
    const res = await move("speaker", id, "contacted");
    assert.equal(res.ok, false);
    assert.match(res.error, /prospect not found/);
    assert.equal(await statusOf(id), "new");
  }));

test("anon has no execute privilege on the function", () =>
  h.t(async () => {
    const id = await insertAs("new", "Anon Try");
    const res = await move("anon", id, "contacted");
    assert.equal(res.ok, false);
    assert.match(res.error, /permission denied/);
  }));
