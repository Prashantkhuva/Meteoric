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
