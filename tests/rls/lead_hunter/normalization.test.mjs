import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setup } from "./harness.mjs";

const vectors = JSON.parse(
  fs.readFileSync(new URL("./golden_vectors.json", import.meta.url), "utf8"),
);
let h;
before(async () => {
  h = await setup(["01_normalization.sql"]);
});

const call = async (fn, input) => {
  let v;
  await h.t(async () => {
    v = (await h.as("owner", `select public.${fn}($1) as v`, [input])).rows[0]
      .v;
  });
  return v;
};

for (const [fn, key] of [
  ["lh_normalize_phone", "phone"],
  ["lh_normalize_email", "email"],
  ["lh_business_domain", "domain"],
]) {
  test(`${fn} matches Python golden vectors`, async () => {
    for (const { input, expected } of vectors[key]) {
      assert.equal(
        await call(fn, input),
        expected,
        `${fn}(${JSON.stringify(input)})`,
      );
    }
  });
}

test("domain suffix rule matches on a dot boundary only", async () => {
  assert.equal(
    await call("lh_business_domain", "https://notfacebook.com"),
    "notfacebook.com",
  );
  assert.equal(
    await call("lh_business_domain", "https://m.facebook.com/x"),
    null,
  );
});

test("helpers_not_callable_by_others", () =>
  h.t(async () => {
    for (const actor of ["anon", "norole", "admin", "service"]) {
      for (const fn of [
        "lh_normalize_phone",
        "lh_normalize_email",
        "lh_business_domain",
      ]) {
        const r = await h.tryAs(actor, `select public.${fn}('x')`);
        assert.equal(r.ok, false, `${actor} ${fn}`);
        assert.match(
          r.error,
          /permission denied for function/,
          `${actor} ${fn}`,
        );
      }
    }
  }));

// ---- SQL is now stricter than Python (owner review). Phase 2 must copy these rules; see the runbook. ----
const domain = (v) => call("lh_business_domain", v);
const email = (v) => call("lh_normalize_email", v);

test("website key is built only from a real domain", async () => {
  for (const junk of [
    "N/A",
    "n/a",
    "NA",
    "-",
    "--",
    "none",
    "None",
    "NONE",
    "nil",
    "www.",
    "http://",
    "localhost",
    "https://none/",
    "n.a",
    "a.b",
    "1.2",
    "192.168.0.1",
    "no website",
    "shop..in",
    "shop.in.",
    ".in",
    "-shop.in",
    "shop-.in",
    "shop_x.in",
  ]) {
    assert.equal(await domain(junk), null, JSON.stringify(junk));
  }
  for (const [input, expected] of [
    ["shop.in", "shop.in"],
    ["https://www.Shop.co.in/x?y=1", "shop.co.in"],
    ["http://my-shop.com", "my-shop.com"],
    ["https://shop.in:8080/a", "shop.in:8080"],
    ["https://xn--80aswg.xn--p1ai", "xn--80aswg.xn--p1ai"],
    ["https://a1.b2.example.com/p", "a1.b2.example.com"],
  ]) {
    assert.equal(await domain(input), expected, input);
  }
});

test("more shared hosts never give a website key", async () => {
  for (const host of [
    "exportersindia.com",
    "aajjo.com",
    "tradeford.com",
    "go4worldbusiness.com",
    "wa.link",
    "fb.com",
    "fb.me",
  ]) {
    assert.equal(await domain(`https://${host}/seller-123`), null, host);
    assert.equal(await domain(`https://www.${host}/x`), null, `www.${host}`);
    assert.equal(
      await domain(`https://shop.${host}/x`),
      null,
      `subdomain of ${host}`,
    );
    assert.equal(
      await domain(`https://not${host}/x`),
      `not${host}`,
      `not a suffix match: not${host}`,
    );
  }
});

test("leading and trailing non-breaking and zero-width characters are removed", async () => {
  const junk = [
    "\u00a0",
    "\u2007",
    "\u202f",
    "\u200b",
    "\u200c",
    "\u200d",
    "\u2060",
    "\ufeff",
    " ",
    "\t",
  ];
  for (const j of junk) {
    assert.equal(
      await email(`${j}${j}A@B.com${j}`),
      "a@b.com",
      `email wrapped in U+${j.codePointAt(0).toString(16)}`,
    );
    assert.equal(
      await domain(`${j}https://www.Shop.in/x${j}${j}`),
      "shop.in",
      `website wrapped in U+${j.codePointAt(0).toString(16)}`,
    );
    assert.equal(
      await domain(`${j}shop.in${j}`),
      "shop.in",
      `bare website wrapped in U+${j.codePointAt(0).toString(16)}`,
    );
  }
  assert.equal(
    await email("\u200b\u00a0\ufeff"),
    null,
    "only invisible characters is blank",
  );
  assert.equal(await domain("\u200bN/A\u00a0"), null);
  assert.equal(
    await email("a\u200bb@c.com"),
    "a\u200bb@c.com",
    "characters inside the value are kept",
  );
});
