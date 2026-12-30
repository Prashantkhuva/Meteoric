import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { waLink } from "../src/lib/wa-link.ts";
import { projects } from "../src/data/projects.ts";
import { caseStudies } from "../src/data/case-studies.ts";
import { clientProjects, homeProjects, homeSteps } from "../src/data/home.ts";
import { homeFaqs } from "../src/data/faqs.ts";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));
const text = (url) => new URL(url).searchParams.get("text");

test("home link has a plain message", () => {
  const url = waLink("919426042923", "/");
  assert.ok(url.startsWith("https://wa.me/919426042923?text="));
  assert.equal(text(url), "Hi Meteoric, I want to talk about a website.");
});

test("other pages are named, without query or hash", () => {
  assert.equal(
    text(waLink("919426042923", "/services?email=a@b.co#x")),
    "Hi Meteoric, I want to talk about a website. (From withmeteoric.com/services)",
  );
});

test("only the three real clients are shown, Max as under development", () => {
  assert.deepEqual(
    homeProjects.map((p) => [p.id, p.status]),
    [
      ["max", "Under development"],
      ["zeel", "Live"],
      ["hotel", "Live"],
    ],
  );
});

test("project pages: right type, and pictures exist", () => {
  const type = Object.fromEntries(projects.map((p) => [p.slug, p.workType]));
  assert.deepEqual(type, {
    "max-kitchenware": "client",
    "zeel-metal": "client",
    "hotel-lee-platinum": "client",
    "lete-em-know": "client",
    "habit-flow": "personal",
    megablog: "personal",
    "mobile-preview-simulator": "personal",
  });
  for (const p of clientProjects) {
    assert.ok(type[p.caseHref.replace("/work/", "")], p.caseHref);
    for (const name of [p.id, `${p.id}-phone`])
      assert.ok(exists(`public/images/clients/${name}.jpg`), name);
  }
  for (const p of projects) {
    const cs = caseStudies.find((c) => c.slug === p.caseStudySlug);
    assert.equal(cs?.workType, p.workType, p.slug);
    for (const src of [p.image, ...(cs.screenshots ?? []).map((s) => s.src)])
      assert.ok(exists(`public${src}`), src);
  }
});

test("steps and answers use the confirmed promises", () => {
  assert.deepEqual(
    homeSteps.map((s) => s.title),
    ["Talk", "Build", "Review", "Launch"],
  );
  assert.equal(
    homeSteps[2].text,
    "You see a working preview and ask for changes before it goes live.",
  );
  const all = homeFaqs.map((f) => f.answer).join(" ");
  assert.match(
    all,
    /You get the full price in writing before we start\. Extra work is priced separately\./,
  );
  assert.match(all, /If the text is not ready, we write it for you\./);
  assert.doesNotMatch(all, /SaaS|founder|startup/i);
});

test("brand: light only, new font, new logo", () => {
  const css = read("src/index.css");
  const layout = read("app/layout.tsx");
  assert.match(css, /--ink:\s*#111111/);
  assert.doesNotMatch(css, /\[data-theme="dark"\]/);
  assert.match(layout, /Bricolage_Grotesque/);
  assert.doesNotMatch(layout, /switzer|Inter\(/i);
  assert.doesNotMatch(read("src/components/sections/Logo.tsx"), /new-meteoric/);
});

test("admin menus portalled into <body> keep Inter", () => {
  assert.match(read("app/admin/layout.tsx"), /variable:\s*"--font-inter"/);
  assert.match(
    read("app/admin/admin-shell.tsx"),
    /body\.classList\.add\(portalFontClass\)/,
  );
  assert.match(
    read("src/index.css"),
    /body\[data-admin\]\s*\{\s*font-family:\s*var\(--font-inter\)/,
  );
});
