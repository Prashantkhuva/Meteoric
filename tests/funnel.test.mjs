import test from "node:test";
import assert from "node:assert/strict";
import {
  FUNNEL_STAGES,
  WRITABLE_TARGET_STATUSES,
  canChangeStage,
  canUseFunnel,
  contactAvailability,
  filterProspects,
  planStageChange,
  stageCounts,
  stageForStatus,
  statusForStage,
  validateNote,
} from "../src/lib/lead-hunter/funnel.js";

const ROWS = [
  { id: 1, business_name: "Sun Clinic", city: "Vadodara", status: "new", phone: "9000000001", email: null },
  { id: 2, business_name: "Moon Bakery", city: "Pune", status: "shortlisted", phone: null, email: "a@b.example" },
  { id: 3, business_name: "Refused Ltd", city: "Vadodara", status: "do_not_contact", phone: "9000000003", email: null },
  { id: 4, business_name: "Old Lead", city: "Surat", status: "previously_contacted", phone: null, email: null },
  { id: 5, business_name: "Won Shop", city: "Pune", status: "won", phone: "9000000005", email: "w@x.example" },
];

test("the six funnel stages map to the DB statuses the admin may write", () => {
  assert.deepEqual(FUNNEL_STAGES, ["discovered", "qualified", "contacted", "replied", "won", "lost"]);
  assert.equal(statusForStage("discovered"), "new");
  assert.equal(statusForStage("qualified"), "shortlisted");
  assert.equal(statusForStage("contacted"), "contacted");
  assert.equal(statusForStage("replied"), "replied");
  assert.equal(statusForStage("won"), "won");
  assert.equal(statusForStage("lost"), "lost");
});

test("demo and unknown stage names are not offered", () => {
  assert.equal(statusForStage("demo"), null);
  assert.equal(statusForStage("qualified-ish"), null);
  assert.equal(statusForStage(""), null);
});

test("a DB status maps back to its funnel stage, and unmapped statuses give null", () => {
  assert.equal(stageForStatus("new"), "discovered");
  assert.equal(stageForStatus("shortlisted"), "qualified");
  assert.equal(stageForStatus("previously_contacted"), null);
  assert.equal(stageForStatus(null), null);
});

test("do_not_contact and duplicate rows cannot be changed from the funnel", () => {
  assert.equal(canChangeStage("do_not_contact"), false);
  assert.equal(canChangeStage("duplicate"), false);
  assert.equal(canChangeStage("new"), true);
  const plan = planStageChange({ currentStatus: "do_not_contact", targetStage: "contacted" });
  assert.equal(plan.ok, false);
});

test("a stage change plan writes the mapped status and a status_change activity", () => {
  const plan = planStageChange({ currentStatus: "new", targetStage: "contacted" });
  assert.deepEqual(plan, {
    ok: true,
    newStatus: "contacted",
    activityKind: "status_change",
    note: "Stage: Discovered -> Contacted",
  });
});

test("the plan never uses a kind outside the DB check (staff is not a kind)", () => {
  for (const stage of FUNNEL_STAGES) {
    const plan = planStageChange({ currentStatus: "new", targetStage: stage });
    if (plan.ok) assert.ok(["status_change", "note"].includes(plan.activityKind));
  }
});

test("unknown target, same stage, and blocked rows give a clear error", () => {
  assert.match(planStageChange({ currentStatus: "new", targetStage: "demo" }).error, /Unknown stage: demo/);
  assert.match(planStageChange({ currentStatus: "new", targetStage: "discovered" }).error, /Already at this stage/);
  assert.match(planStageChange({ currentStatus: "duplicate", targetStage: "won" }).error, /cannot be changed/);
});

test("previously_contacted and archived rows are read-only in the funnel", () => {
  assert.equal(canChangeStage("previously_contacted"), false);
  assert.equal(canChangeStage("archived"), false);
  for (const status of ["previously_contacted", "archived"]) {
    for (const stage of FUNNEL_STAGES) {
      const plan = planStageChange({ currentStatus: status, targetStage: stage });
      assert.equal(plan.ok, false, `${status} -> ${stage} must be blocked`);
      assert.match(plan.error, /cannot be changed/);
    }
  }
});

test("only the six funnel statuses can be written by the funnel", () => {
  assert.deepEqual(WRITABLE_TARGET_STATUSES, ["new", "shortlisted", "contacted", "replied", "won", "lost"]);
});

test("only superadmin and admin may use the funnel", () => {
  assert.equal(canUseFunnel("superadmin"), true);
  assert.equal(canUseFunnel("admin"), true);
  assert.equal(canUseFunnel("speaker"), false);
  assert.equal(canUseFunnel("none"), false);
  assert.equal(canUseFunnel(null), false);
  assert.equal(canUseFunnel(undefined), false);
});

test("notes are trimmed, must not be empty, and are capped at 500 characters", () => {
  assert.deepEqual(validateNote("  called, no answer  "), { ok: true, value: "called, no answer" });
  assert.equal(validateNote("   ").ok, false);
  assert.equal(validateNote("x".repeat(500)).ok, true);
  assert.equal(validateNote("x".repeat(501)).ok, false);
});

test("the list filter combines stage and text search", () => {
  assert.deepEqual(filterProspects(ROWS, { stage: "all", query: "" }).map((r) => r.id), [1, 2, 3, 4, 5]);
  assert.deepEqual(filterProspects(ROWS, { stage: "discovered", query: "" }).map((r) => r.id), [1]);
  assert.deepEqual(filterProspects(ROWS, { stage: "all", query: "pune" }).map((r) => r.id), [2, 5]);
  assert.deepEqual(filterProspects(ROWS, { stage: "won", query: "pune" }).map((r) => r.id), [5]);
  assert.deepEqual(filterProspects(ROWS, { stage: "lost", query: "" }).map((r) => r.id), []);
});

test("contact availability is a yes/no per channel, without the number itself", () => {
  assert.deepEqual(contactAvailability(ROWS[0]), { phone: true, email: false });
  assert.deepEqual(contactAvailability(ROWS[1]), { phone: false, email: true });
  assert.deepEqual(contactAvailability(ROWS[3]), { phone: false, email: false });
});

test("stage counts count only funnel statuses", () => {
  const counts = stageCounts(ROWS);
  assert.equal(counts.discovered, 1);
  assert.equal(counts.qualified, 1);
  assert.equal(counts.won, 1);
  assert.equal(counts.contacted, 0);
  // do_not_contact and previously_contacted are not in any funnel stage
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 3);
});
