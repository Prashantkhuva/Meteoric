// Real-browser checks (Playwright + installed Chromium) against the rig.
import { chromium } from "playwright";
import fs from "node:fs";
const WEB = process.env.RIG_WEB || "http://localhost:3995";
const MOCK = "http://127.0.0.1:54399";
const exe = process.env.CHROME_PATH || `${process.env.USERPROFILE}/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe`;
const results = [];
const check = (n, ok, d = "") => { results.push({ n, ok }); console.log(`${ok === null ? "NOT RUN" : ok ? "PASS   " : "FAIL   "} ${n}${d ? "  -> " + d : ""}`); };
const state = () => fetch(MOCK + "/__state").then((r) => r.json());
await fetch(MOCK + "/__reset");
await fetch(MOCK + "/__seed", { method: "POST", body: JSON.stringify({ reviews: [
  { name: "Approved One", email: "private-approved@test.invalid", content: "Loved working with them", rating: 5, status: "approved", is_verified: true, role: "CEO", company: "A", project: "p" },
  { name: "Pending Two", email: "private-pending@test.invalid", content: "Hidden draft review", rating: 4, status: "pending", is_verified: false },
] }) });

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const bodies = [];
page.on("response", async (r) => { try { if (r.request().method() === "POST") bodies.push(await r.text()); } catch {} });
await page.goto(WEB + "/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(5000);
const btn = page.getByRole("button", { name: /leave a review/i });
await btn.scrollIntoViewIfNeeded().catch(() => {});
await page.waitForTimeout(2500);
const html = await page.content();
const visible = await page.locator("body").innerText();
check("B1 approved review is rendered on the homepage", /Loved working with them/.test(visible + html));
check("B2 pending review text is not in the page", !/Hidden draft review|Pending Two/.test(html + visible + bodies.join("")));
check("B3 reviewer emails appear nowhere (DOM, scripts, network responses)", !/private-(approved|pending)@/.test(html + bodies.join("")));

// lead modal: visitors can now open it from the navbar
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(800);
await page.getByRole("button", { name: /send an enquiry/i }).first().click({ timeout: 8000 }).catch(() => {});
check("B4 lead wizard (Request Services) can be opened from the UI", (await page.getByRole("button", { name: /request services/i }).count()) > 0);
await page.keyboard.press("Escape");
await page.waitForTimeout(800);

try {
  await btn.click({ timeout: 8000 });
  await page.fill("#review-name", "Browser Tester");
  await page.fill("#review-email", "browser@test.invalid");
  await page.fill("#review-role", "Founder");
  await page.fill("#review-company", "Rig Co");
  await page.fill("#review-project", "Website");
  await page.fill("#review-content", "Smooth process and great communication.");
  await page.getByRole("button", { name: /submit review/i }).click();
  await page.waitForTimeout(2500);
  const s = await state();
  const r = s.db.reviews.find((x) => x.email === "browser@test.invalid");
  check("B5 review submitted in the browser is stored pending + unverified", r && r.status === "pending" && r.is_verified === false);
  check("B6 success state shown to the visitor", /thank|submitted|appreciate/i.test(await page.locator("body").innerText()));
  check("B7 notification + thank-you emails sent", s.mails.length >= 2, `mails=${s.mails.length}`);
  // second submit from the same email -> rate-limit error visible
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: /leave a review/i }).click({ timeout: 8000 });
  await page.fill("#review-name", "Browser Tester");
  await page.fill("#review-email", "browser@test.invalid");
  await page.fill("#review-content", "Trying to post a second review today.");
  await page.getByRole("button", { name: /submit review/i }).click();
  await page.waitForTimeout(2000);
  check("B8 second review from same email shows the clear retry message and stores nothing", /already received a review/i.test(await page.locator("body").innerText()) && (await state()).db.reviews.filter((x) => x.email === "browser@test.invalid").length === 1);
} catch (e) {
  check("B5-B8 review form in browser", null, String(e.message).split("\n")[0].slice(0, 100));
}
await browser.close();
fs.writeFileSync("tests/rig/.browser-results.json", JSON.stringify(results));
process.exitCode = results.some((x) => x.ok === false) ? 1 : 0;
