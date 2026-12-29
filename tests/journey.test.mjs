import { test } from "node:test";
import assert from "node:assert/strict";
import { buildJourneys, rollupText, buildNeedsMove } from "../src/lib/journey.ts";

const P = (id, name, status = "active") => ({ id, name, status });
const run = (projects, contracts = [], invoices = []) => buildJourneys({ projects, contracts, invoices });

test("new project: next is sending the contract, your move", () => {
  const { journeys } = run([P(1, "Site")]);
  assert.equal(journeys[0].done, 1);
  assert.deepEqual(journeys[0].next, { label: "Send the contract", turn: "you", action: "project" });
  assert.equal(journeys[0].steps[1].state, "current");
});

test("contract sent but unsigned: waiting on the client", () => {
  const { journeys } = run([P(1, "Site")], [{ project_id: 1, status: "viewed" }]);
  assert.deepEqual(journeys[0].next, { label: "Waiting for the client to sign", turn: "client", action: "project" });
});

test("signed contract: you countersign next", () => {
  const { journeys } = run([P(1, "Site")], [{ project_id: 1, status: "signed" }]);
  assert.deepEqual(journeys[0].next, { label: "Countersign the contract", turn: "you", action: "project" });
});

test("a voided contract does not count; the furthest live one does", () => {
  const { journeys } = run([P(1, "Site")], [
    { project_id: 1, status: "voided" },
    { project_id: 1, status: "completed" },
  ]);
  assert.equal(journeys[0].steps.find((s) => s.key === "countersigned").state, "done");
});

test("draft invoice is not sent; overdue changes the wording", () => {
  const done = [{ project_id: 1, status: "completed" }];
  let j = run([P(1, "Site")], done, [{ project_id: 1, status: "draft" }]).journeys[0];
  assert.equal(j.next.label, "Send the invoice");
  j = run([P(1, "Site")], done, [{ project_id: 1, status: "overdue" }]).journeys[0];
  assert.equal(j.next.label, "Payment overdue, follow up");
});

test("several invoices: paid only when all sent ones are paid, with a count", () => {
  const done = [{ project_id: 1, status: "completed" }];
  const j = run([P(1, "Site")], done, [
    { project_id: 1, status: "paid" },
    { project_id: 1, status: "sent" },
  ]).journeys[0];
  const paid = j.steps.find((s) => s.key === "paid");
  assert.equal(paid.state, "current");
  assert.equal(paid.detail, "1 of 2 invoices");
});

test("finished project has no next step; cancelled projects are left out", () => {
  const { journeys, rollup } = run(
    [P(1, "Site", "completed"), P(2, "Old", "cancelled")],
    [{ project_id: 1, status: "completed" }],
    [{ project_id: 1, status: "paid" }],
  );
  assert.equal(journeys.length, 1);
  assert.equal(journeys[0].next, null);
  assert.equal(rollup.finished, 1);
  assert.equal(rollupText(rollup), "All 1 done");
});

test("roll-up prefers a project where it is your move", () => {
  const { rollup } = run(
    [P(1, "Waiting one"), P(2, "Mine")],
    [{ project_id: 1, status: "sent" }],
  );
  assert.equal(rollup.yourMove, 1);
  assert.equal(rollup.waiting, 1);
  assert.equal(rollup.next.project, "Mine");
  assert.equal(rollupText(rollup), "0/2 done · Your move: Send the contract");
});

test("no projects: no journey and no text", () => {
  const { journeys, rollup } = run([]);
  assert.equal(journeys.length, 0);
  assert.equal(rollupText(rollup), "");
});

test("next step points at where it is done: new invoice, a draft, or the unpaid one", () => {
  const done = [{ project_id: 1, status: "completed" }];
  let n = run([P(1, "Site")], done).journeys[0].next;
  assert.deepEqual([n.action, n.invoice_id], ["new_invoice", undefined]);
  n = run([P(1, "Site")], done, [{ id: 7, project_id: 1, status: "draft" }]).journeys[0].next;
  assert.deepEqual([n.action, n.invoice_id], ["invoice", 7]);
  n = run([P(1, "Site")], done, [{ id: 8, project_id: 1, status: "paid" }, { id: 9, project_id: 1, status: "sent" }]).journeys[0].next;
  assert.deepEqual([n.action, n.invoice_id], ["invoice", 9]);
});

test("needs-move lists your moves before waiting, across clients, and skips finished ones", () => {
  const P2 = (id, name, client_id, status = "active") => ({ id, name, status, client_id });
  const out = buildNeedsMove({
    clients: [{ id: 1, name: "Asha" }, { id: 2, name: "Ravi" }, { id: 3, name: "Done Co" }],
    projects: [P2(1, "Site", 1), P2(2, "App", 2), P2(3, "Old", 3, "completed")],
    contracts: [{ project_id: 1, status: "sent" }, { project_id: 3, status: "completed" }],
    invoices: [{ id: 5, project_id: 3, status: "paid", client_id: 3 }],
  });
  assert.equal(out.you, 1);
  assert.equal(out.waiting, 1);
  assert.deepEqual(out.items.map((i) => [i.client_name, i.turn]), [["Ravi", "you"], ["Asha", "client"]]);
  assert.equal(out.items[0].label, "Send the contract");
});

test("delivered project with no contract on file never asks for one", () => {
  const { journeys } = run([P(1, "Site", "completed")], [], [{ id: 5, project_id: 1, status: "paid" }]);
  assert.equal(journeys[0].next, null);
});

test("with one live project, an invoice not linked to a project counts for it", () => {
  const { journeys } = run([P(1, "Site", "completed")], [], [{ id: 5, project_id: null, status: "paid" }]);
  assert.equal(journeys[0].steps.find((s) => s.key === "paid").state, "done");
  assert.equal(journeys[0].next, null);
});

test("with several projects, an unlinked invoice is not guessed onto any", () => {
  const { journeys } = run([P(1, "A"), P(2, "B")], [], [{ id: 5, project_id: null, status: "paid" }]);
  assert.equal(journeys[0].steps.find((s) => s.key === "invoiced").state, "todo");
});
