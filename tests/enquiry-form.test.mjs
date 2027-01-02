import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currencyForCode,
  formatAmount,
  minBudget,
  safeChoices,
  stepErrors,
} from "../src/lib/enquiry-form.ts";

const data = {
  services: ["Websites"],
  name: "Riya Shah",
  email: "riya@example.com",
  countryCode: "+91",
  phone: "98765 43210",
  details: "We make steel racks",
  currency: "INR",
  budget: "8000",
};

test("currency follows the country, and USD is the default", () => {
  assert.equal(currencyForCode("+91"), "INR");
  assert.equal(currencyForCode("+44"), "GBP");
  assert.equal(currencyForCode("+49"), "EUR");
  assert.equal(currencyForCode("+998"), "USD");
});

test("INR and USD minimums are fixed, the others follow the live rate", () => {
  const rates = { INR: 95, EUR: 0.9, USD: 1 };
  assert.equal(minBudget("INR", rates), 8000);
  assert.equal(minBudget("USD", rates), 150);
  assert.equal(minBudget("EUR", rates), 135);
  assert.equal(minBudget("EUR", null), 137);
  assert.equal(minBudget("GBP", rates), 114);
});

test("amounts use Indian grouping only for INR", () => {
  assert.equal(formatAmount("1250000", "INR"), "12,50,000");
  assert.equal(formatAmount("1250000", "USD"), "1,250,000");
  assert.equal(formatAmount("", "INR"), "");
});

test("a complete form has no messages", () => {
  for (const step of [1, 2, 3])
    assert.deepEqual(stepErrors(step, data, 8000), {});
});

test("each step names what is missing", () => {
  const empty = {
    ...data,
    services: [],
    name: " ",
    email: "riya@",
    phone: "12",
    details: "",
    budget: "7999",
  };
  assert.deepEqual(Object.keys(stepErrors(1, empty, 8000)), ["services"]);
  assert.deepEqual(Object.keys(stepErrors(2, empty, 8000)), [
    "name",
    "email",
    "phone",
    "details",
  ]);
  assert.equal(stepErrors(3, empty, 8000).budget, "Enter ₹8,000 or more");
  assert.ok(stepErrors(3, { ...data, budget: "" }, 8000).budget);
});

test("the automatic reply never repeats a stranger's own text", () => {
  assert.deepEqual(
    safeChoices({
      services: "Websites, Win a prize at evil.example, Web apps",
      budget: "INR 60000",
    }),
    { services: "Websites, Web apps", budget: "INR 60,000" },
  );
  assert.deepEqual(
    safeChoices({ services: "buy now", budget: "USD 150 evil.example" }),
    { services: "", budget: "" },
  );
  assert.deepEqual(safeChoices({}), { services: "", budget: "" });
});
