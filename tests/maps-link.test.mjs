import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { splitMapsLink } from "../src/lib/maps-link.ts";

test("no link: note unchanged", () => {
  assert.deepEqual(splitMapsLink("Call after 5 pm"), { url: null, rest: "Call after 5 pm" });
  assert.deepEqual(splitMapsLink(null), { url: null, rest: "" });
  assert.deepEqual(splitMapsLink(""), { url: null, rest: "" });
});

test("pulls out each kind of Google Maps link", () => {
  for (const u of [
    "https://www.google.com/maps/place/Zeel+Metal/@22.3,70.8,17z/data=!4m6",
    "https://google.com/maps?cid=3436911281989927929",
    "https://maps.google.com/?cid=3436911281989927929",
    "https://www.google.co.in/maps/search/zeel+metal",
    "https://maps.app.goo.gl/AbC123xyz",
    "https://goo.gl/maps/AbC123xyz",
  ]) assert.equal(splitMapsLink(`Seen online ${u} ok`).url, u, u);
});

test("drops the label and the link, keeps the rest of the note", () => {
  const { url, rest } = splitMapsLink("Good fit, no site.\nGoogle Maps: https://maps.app.goo.gl/AbC123\nRating 4.6");
  assert.equal(url, "https://maps.app.goo.gl/AbC123");
  assert.equal(rest, "Good fit, no site.\nRating 4.6");
});

test("a note that is only the link leaves an empty note", () => {
  assert.deepEqual(splitMapsLink("Maps link - https://maps.app.goo.gl/AbC123"), {
    url: "https://maps.app.goo.gl/AbC123",
    rest: "",
  });
});

test("trailing punctuation is not part of the link; other URLs are left alone", () => {
  assert.equal(splitMapsLink("see https://maps.app.goo.gl/AbC123.").url, "https://maps.app.goo.gl/AbC123");
  const site = "Site: https://zeelmetal.com/about";
  assert.deepEqual(splitMapsLink(site), { url: null, rest: site });
});

test("the Dart helper uses the same pattern", () => {
  const ts = readFileSync(new URL("../src/lib/maps-link.ts", import.meta.url), "utf8");
  const dart = readFileSync(new URL("../mobile/lib/core/maps_link.dart", import.meta.url), "utf8");
  const grab = (s, re) => re.exec(s)[1];
  assert.equal(
    grab(ts, /URL_PATTERN =\s*\/(.+?)\/i;/s).replace(/\s+/g, ""),
    grab(dart, /_urlPattern = RegExp\(\s*r'''(.+?)''',\s*caseSensitive/s).replace(/\s+/g, ""),
  );
});

test("the leads query sorts lost last, and survives a database without the column", () => {
  const actions = readFileSync(new URL("../app/admin/actions.ts", import.meta.url), "utf8");
  assert.match(actions, /\.order\("is_lost", \{ ascending: true \}\)/);
  assert.match(actions, /is_lost/);
  const mig = readFileSync(new URL("../supabase/migrations/20261230000002_leads_is_lost.sql", import.meta.url), "utf8");
  assert.match(mig, /generated always as \(status = 'lost'\) stored/);
});
