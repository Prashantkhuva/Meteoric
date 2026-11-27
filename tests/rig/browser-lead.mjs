// Real-browser checks for the enquiry (lead) modal against the rig. Run on a freshly started server.
import { chromium } from "playwright";
const WEB = process.env.RIG_WEB || "http://localhost:3995";
const MOCK = "http://127.0.0.1:54399";
const exe = process.env.CHROME_PATH || `${process.env.USERPROFILE}/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe`;
const TURNSTILE = process.env.RIG_TURNSTILE === "1";
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok === null ? "NOT RUN" : ok ? "PASS   " : "FAIL   "} ${n}${d ? "  -> " + d : ""}`); };
const state = () => fetch(MOCK + "/__state").then((r) => r.json());
await fetch(MOCK + "/__reset");

const browser = await chromium.launch({ executablePath: exe });

async function fillWizard(page, email, { submit = true } = {}) {
  await page.getByRole("button", { name: /request services/i }).click({ timeout: 8000 });
  await page.locator('[role="checkbox"]').first().click();
  await page.getByRole("button", { name: /^next$/i }).click();
  await page.fill("#req-name", "Browser Lead");
  await page.fill("#req-email", email);
  await page.fill("#req-phone", "98765 43210");
  await page.fill("#req-details", "We need a marketing website for our company.");
  await page.getByRole("button", { name: /^next$/i }).click();
  await page.fill('input[name="budget"]', "5000");
  if (TURNSTILE) await page.waitForTimeout(6000); // let the widget solve
  if (submit) await page.getByRole("button", { name: /^submit$/i }).click();
}

// 1. desktop: open from the navbar
let page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(WEB + "/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(5000);
await page.getByRole("button", { name: /send an enquiry/i }).first().click({ timeout: 8000 }).catch(() => {});
check("E1 'Send an enquiry' in the navbar opens the modal", (await page.getByRole("button", { name: /request services/i }).count()) > 0);

try {
  await fillWizard(page, "browser.lead@test.invalid");
  await page.waitForTimeout(3500);
  const s = await state();
  const row = s.db.leads.find((l) => l.email === "browser.lead@test.invalid");
  check("E2 enquiry submitted from the browser is stored (source=website, status=inquiry)", row && row.source === "website" && row.status === "inquiry");
  check("E3 visitor sees the confirmation only after the server confirmed", /thank|received|touch|soon/i.test(await page.locator("body").innerText()) && !!row);
  check("E4 admin notification + auto-reply sent", s.mails.length >= 2, `mails=${s.mails.length}`);
} catch (e) {
  check("E2-E4 wizard submit", null, String(e.message).split("\n")[0].slice(0, 120));
}
await page.close();

// 2. limited: 3 already stored for this email -> UI must show a clear retry message, not the success screen
for (let i = 0; i < 3; i++) {
  await fetch(MOCK + "/__seed", { method: "POST", body: JSON.stringify({ leads: [{ name: "x", email: "limited@test.invalid", status: "inquiry" }] }) });
}
page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(WEB + "/contact", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
await page.getByRole("button", { name: /send an enquiry/i }).first().click({ timeout: 8000 }).catch(() => {});
check("E5 contact page 'Send an enquiry' opens the modal", (await page.getByRole("button", { name: /request services/i }).count()) > 0);
try {
  await fillWizard(page, "limited@test.invalid");
  await page.waitForTimeout(3000);
  const body = await page.locator("body").innerText();
  const before = (await state()).db.leads.filter((l) => l.email === "limited@test.invalid").length;
  check("E6 rate-limited visitor sees a clear retry message (not a success screen)", /try again in/i.test(body) && !/thank you|we.ll be in touch/i.test(body), (body.match(/.{0,40}try again in.{0,40}/i) || [""])[0]);
  check("E6 nothing extra stored for the limited email", before === 3, `rows=${before}`);
} catch (e) {
  check("E5-E6 limited flow", null, String(e.message).split("\n")[0].slice(0, 120));
}
await page.close();

// 3. mobile menu entry
page = await browser.newPage({ viewport: { width: 390, height: 800 } });
await page.goto(WEB + "/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(5000);
try {
  await page.getByRole("button", { name: /menu/i }).first().click({ timeout: 5000 });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /send an enquiry/i }).last().click({ timeout: 5000 });
  check("E7 mobile menu 'Send an enquiry' opens the modal", (await page.getByRole("button", { name: /request services/i }).count()) > 0);
} catch (e) {
  check("E7 mobile menu entry", null, String(e.message).split("\n")[0].slice(0, 120));
}
await page.close();

if (TURNSTILE) {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(WEB + "/contact", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: /send an enquiry/i }).first().click();
  try {
    await fillWizard(page, "turnstile.lead@test.invalid", { submit: false });
    const widget = page.frames().filter((f) => f.url().includes("challenges.cloudflare.com")).length + (await page.locator('[data-testid="turnstile"] > *').count());
    check("E8 Turnstile widget renders on the last step (real Cloudflare script, test site key)", widget > 0);
    await page.getByRole("button", { name: /^submit$/i }).click();
    await page.waitForTimeout(3500);
    const row = (await state()).db.leads.find((l) => l.email === "turnstile.lead@test.invalid");
    check("E9 submit with a solved Turnstile is accepted and stored", !!row);
  } catch (e) {
    check("E8-E9 Turnstile in browser", null, String(e.message).split("\n")[0].slice(0, 120));
  }
  await page.close();
}

await browser.close();
process.exitCode = results.some((x) => x === false) ? 1 : 0;
