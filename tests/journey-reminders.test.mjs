import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planContractReminders,
  planInvoiceReminders,
  reachedThreshold,
} from "../src/lib/journey-reminders.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-30T04:00:00Z");
const ago = (d) => new Date(NOW - d * DAY).toISOString();
const contract = (over = {}) => ({
  id: 1,
  status: "sent",
  created_at: ago(0),
  client_id: 9,
  project: { name: "Site", status: "active" },
  client: { name: "Asha" },
  ...over,
});
const invoice = (over = {}) => ({
  id: 5,
  status: "sent",
  invoice_number: "INV-1",
  total: 5000,
  currency: "INR",
  due_date: ago(0),
  client: { name: "Asha" },
  ...over,
});

test("reachedThreshold returns the highest threshold reached", () => {
  assert.equal(reachedThreshold(2, [3, 7, 14]), null);
  assert.equal(reachedThreshold(3, [3, 7, 14]), 3);
  assert.equal(reachedThreshold(10, [3, 7, 14]), 7);
  assert.equal(reachedThreshold(99, [3, 7, 14]), 14);
});

test("unsigned contract: quiet before day 3, then one nudge per threshold", () => {
  assert.deepEqual(
    planContractReminders([contract({ created_at: ago(2) })], NOW),
    [],
  );
  const [p] = planContractReminders([contract({ created_at: ago(3) })], NOW);
  assert.equal(p.type, "contract_unsigned");
  assert.equal(p.dedupeKey, "contract_unsigned:1:3");
  assert.deepEqual([p.entityType, p.entityId], ["client", 9]);
  assert.match(p.body, /Sent 3 days ago/);
  const [q] = planContractReminders([contract({ created_at: ago(8) })], NOW);
  assert.equal(q.dedupeKey, "contract_unsigned:1:7");
});

test("a missed run fires only the highest threshold, not a burst", () => {
  const plans = planContractReminders([contract({ created_at: ago(20) })], NOW);
  assert.equal(plans.length, 1);
  assert.equal(plans[0].dedupeKey, "contract_unsigned:1:14");
});

test("viewed counts as unsigned; an expired link says so", () => {
  const [p] = planContractReminders(
    [contract({ status: "viewed", created_at: ago(5), expires_at: ago(1) })],
    NOW,
  );
  assert.equal(p.type, "contract_unsigned");
  assert.match(p.body, /link has expired/);
});

test("client signed, waiting on us: countersign nudge from day 1", () => {
  assert.deepEqual(
    planContractReminders(
      [contract({ status: "signed", signed_at: ago(0) })],
      NOW,
    ),
    [],
  );
  const [p] = planContractReminders(
    [contract({ status: "signed", signed_at: ago(1) })],
    NOW,
  );
  assert.equal(p.type, "contract_countersign");
  assert.equal(p.dedupeKey, "contract_countersign:1:1");
  assert.match(p.title, /Countersign for Asha/);
});

test("completed, declined, voided contracts and closed projects never nudge", () => {
  for (const status of ["completed", "declined", "voided"])
    assert.deepEqual(
      planContractReminders(
        [contract({ status, created_at: ago(30), signed_at: ago(30) })],
        NOW,
      ),
      [],
    );
  for (const status of ["completed", "cancelled"])
    assert.deepEqual(
      planContractReminders(
        [contract({ created_at: ago(30), project: { name: "S", status } })],
        NOW,
      ),
      [],
    );
});

test("a contract with no client still nudges but has no deep link", () => {
  const [p] = planContractReminders(
    [contract({ created_at: ago(3), client_id: null, client: null })],
    NOW,
  );
  assert.deepEqual([p.entityType, p.entityId], [null, null]);
  assert.match(p.title, /the client/);
});

test("overdue invoice: repeat nudges at 7, 14 and 30 days past due", () => {
  assert.deepEqual(
    planInvoiceReminders([invoice({ due_date: ago(6) })], NOW),
    [],
  );
  const [p] = planInvoiceReminders([invoice({ due_date: ago(7) })], NOW);
  assert.equal(p.type, "invoice_overdue");
  assert.equal(p.dedupeKey, "invoice_overdue:5:7");
  assert.equal(p.body, "Asha · INR 5000.00 · 7 days overdue");
  assert.equal(
    planInvoiceReminders([invoice({ due_date: ago(40) })], NOW)[0].dedupeKey,
    "invoice_overdue:5:30",
  );
});

test("a partly paid invoice nudges with what is left", () => {
  const [p] = planInvoiceReminders(
    [invoice({ status: "partial", balance: 1500, due_date: ago(8) })],
    NOW,
  );
  assert.match(p.body, /INR 1500\.00/);
});

test("paid, draft and cancelled invoices never nudge", () => {
  for (const status of ["paid", "draft", "cancelled"])
    assert.deepEqual(
      planInvoiceReminders([invoice({ status, due_date: ago(40) })], NOW),
      [],
    );
});

test("the daily route runs the nudges and the migration allows the new types", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(
    read("app/api/cron/check-overdue/route.ts"),
    /runJourneyReminders\(supabase\)/,
  );
  const mig = read(
    "supabase/migrations/20261230000001_reminder_notification_types.sql",
  );
  assert.match(mig, /'contract_unsigned'/);
  assert.match(mig, /'contract_countersign'/);
});
