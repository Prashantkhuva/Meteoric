import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/alias-hook.mjs", import.meta.url);

const m = await import("../src/lib/whatsapp/messages.ts");
const { plainText } = await import("../src/lib/whatsapp/notify-core.ts");

test("invoice message: bold labels, amount, due date, sign-off", () => {
  const t = m.invoiceSentMessage("Dummy Client", {
    invoice_number: "INV-0003",
    currency: "INR",
    total: 100,
    due_date: "2027-01-05",
  });
  assert.equal(
    t,
    "Hi *Dummy Client*,\n\nYour invoice is attached. We have also emailed it to you.\n\n*Invoice*: INV-0003\n*Amount*: INR 100.00\n*Due*: 5 Jan 2027\n\n_Team Meteoric_",
  );
});

test("empty fields are left out and a missing name falls back to Hi,", () => {
  const t = m.invoiceSentMessage(null, { invoice_number: "X", total: 5 });
  assert.ok(t.startsWith("Hi,\n\n"));
  assert.ok(!t.includes("*Due*"));
  assert.ok(t.includes("*Amount*: USD 5.00"));
});

test("user text cannot inject WhatsApp formatting", () => {
  const t = m.proposalSentMessage("A*B_C", "Site *redesign*");
  assert.ok(t.includes("Hi *ABC*,"));
  assert.ok(t.includes("*Proposal*: Site redesign"));
});

test("contract invite keeps the link on its own line", () => {
  const t = m.contractInviteMessage(
    "Sam",
    "Agreement: Site",
    "https://x.test/sign/abc",
    14,
  );
  assert.ok(t.includes("*Review and sign*\nhttps://x.test/sign/abc"));
  assert.ok(t.includes("_The link works for 14 days._"));
});

test("custom email: bold subject, body, attachment names", () => {
  assert.equal(
    m.customEmailMessage("Update", "Hello there", ["a.pdf", "b.pdf"]),
    "*Update*\n\nHello there\n\n_Attached: a.pdf, b.pdf_",
  );
  assert.equal(m.customEmailMessage("Update", "Hi"), "*Update*\n\nHi");
});

test("plainText keeps links, bullets and emphasis", () => {
  const out = plainText(
    '<p>See <a href="https://x.test/a">our page</a> and <b>this</b></p><ul><li>One</li><li>Two</li></ul>',
  );
  assert.equal(out, "See our page (https://x.test/a) and *this*\n• One\n• Two");
});

test("contract messages do not repeat the Agreement: prefix", () => {
  for (const t of [
    m.contractInviteMessage("Sam", "Agreement: Site", "https://x.test/s", 14),
    m.contractSignedMessage("Sam", "Agreement: Site"),
    m.contractCompletedMessage("Sam", "Agreement: Site"),
  ]) {
    assert.ok(t.includes("*Agreement*: Site\n"));
    assert.ok(!t.includes("Agreement: Agreement"));
  }
});
