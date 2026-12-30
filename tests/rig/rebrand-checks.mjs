// Browser checks for the rebranded public pages. Start the rig first (mock-server.mjs, then start.sh).
// Usage: node tests/rig/rebrand-checks.mjs [base URL]
// Never submits a form. Every request to a host other than localhost is blocked.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = process.argv[2] || "http://localhost:3995";
const LOCAL = ["localhost", "127.0.0.1"];
const SIZES = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};

let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.message.split("\n")[0]}`);
  }
}

// Uses the installed Chrome, or the browser at CHROME_PATH.
// Scrollbars stay on, so a page that jumps when its scrollbar goes away is noticed.
const browser = await chromium.launch({
  ignoreDefaultArgs: ["--hide-scrollbars"],
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
});

/** Opens a page in a fresh context and waits until React has taken over the header. */
async function open(path, viewport, options = {}) {
  const context = await browser.newContext({ viewport, ...options });
  context.setDefaultTimeout(8000);
  await context.route(
    (url) => !LOCAL.includes(url.hostname),
    (route) => route.abort(),
  );
  await context.addInitScript(() => {
    // The old loading screen covers the first page view.
    sessionStorage.setItem("meteoric-preloader-seen", "1");
    window.dataLayer = [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
  });
  const page = await context.newPage();
  await page.goto(BASE + path, { waitUntil: "load", timeout: 120000 });
  await page.waitForFunction(
    () => {
      const el = document.querySelector("header a, header button");
      return el && Object.keys(el).some((k) => k.startsWith("__reactProps"));
    },
    null,
    { timeout: 30000 },
  );
  return page;
}

const events = (page, name) =>
  page.evaluate(
    (n) => window.dataLayer.filter((e) => e[1] === n).map((e) => e[2]),
    name,
  );

/** Scrolls down, opens something over the page and turns the wheel: page and header must not move. */
async function staysPut(page, openIt, layer) {
  // Smooth scrolling starts late and moves a fresh page to the top once.
  await page.waitForFunction(() =>
    document.documentElement.classList.contains("lenis"),
  );
  await page.waitForTimeout(1600);
  await page.evaluate(() => window.scrollTo(0, 1000));
  await page.waitForTimeout(500);
  const read = () =>
    page.evaluate(() => ({
      scroll: Math.round(scrollY),
      header: document.querySelector("header").getBoundingClientRect().top,
      logo: document.querySelector("header svg").getBoundingClientRect().left,
    }));
  const before = await read();
  assert.ok(before.scroll > 900, `scrolled to ${before.scroll}`);
  assert.equal(before.header, 0);
  await openIt();
  await visible(layer);
  assert.deepEqual(await read(), before, "after opening");
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(1200);
  assert.deepEqual(await read(), before, "after the wheel");
  await page.keyboard.press("Escape");
  await hidden(layer);
  await page.waitForTimeout(300);
  assert.deepEqual(await read(), before, "after closing");
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(1200);
  assert.ok((await read()).scroll > before.scroll, "the page scrolls again");
}

const visible = (locator) => locator.waitFor({ state: "visible" });
const hidden = (locator) => locator.waitFor({ state: "hidden" });

for (const path of ["/", "/services"]) {
  for (const [size, viewport] of Object.entries(SIZES)) {
    const at = `${path} ${size}:`;
    const page = await open(path, viewport);
    const header = page.locator("header").first();
    const footer = page.locator("footer").last();
    const book = header.getByRole("link", { name: "Book a call" });
    const callDialog = page.getByRole("dialog", { name: "Book a call" });
    const form = page.getByRole("dialog", { name: "Get Started" });
    const menu = page.getByRole("dialog", { name: "Menu" });
    const menuButton = header.getByRole("button", { name: /menu/i });
    const samePage = () => assert.equal(new URL(page.url()).pathname, path);

    await check(`${at} header Book a call is at least 44px high`, async () => {
      await visible(book);
      assert.ok((await book.boundingBox()).height >= 44);
      assert.equal(await book.getAttribute("href"), "/booking");
    });

    await check(
      `${at} Book a call opens the pop-up, tracked once`,
      async () => {
        await book.click();
        await visible(callDialog);
        samePage();
        assert.equal((await events(page, "booking_click")).length, 1);
        await page.keyboard.press("Escape");
        await hidden(callDialog);
      },
    );

    if (size === "desktop") {
      await check(`${at} menu reads Work, Services, About, Blog`, async () => {
        assert.deepEqual(
          await header
            .getByRole("navigation")
            .getByRole("link")
            .allInnerTexts(),
          ["Work", "Services", "About", "Blog"],
        );
      });

      await check(
        `${at} Send an enquiry opens and closes the form`,
        async () => {
          const link = header.getByRole("link", { name: "Send an enquiry" });
          await link.click();
          await visible(form);
          samePage();
          assert.equal((await events(page, "enquiry_click")).length, 1);
          await page.keyboard.press("Escape");
          await hidden(form);
        },
      );

      await check(
        `${at} Ctrl+click opens the booking page in a tab`,
        async () => {
          const [tab] = await Promise.all([
            page.context().waitForEvent("page"),
            book.click({ modifiers: ["ControlOrMeta"] }),
          ]);
          await tab.waitForURL("**/booking", { waitUntil: "commit" });
          await tab.close();
          samePage();
          assert.equal(await callDialog.count(), 0);
        },
      );
    } else {
      await check(`${at} menu takes focus, Escape gives it back`, async () => {
        await menuButton.click();
        await visible(menu);
        await page.waitForFunction(() =>
          document
            .querySelector('[role="dialog"]')
            ?.contains(document.activeElement),
        );
        for (let i = 0; i < 12; i++) {
          await page.keyboard.press("Tab");
          assert.ok(
            await menu.evaluate((el) => el.contains(document.activeElement)),
            `focus left the menu after ${i + 1} tabs`,
          );
        }
        await page.keyboard.press("Escape");
        await hidden(menu);
        assert.ok(
          await menuButton.evaluate((el) => el === document.activeElement),
          "focus is back on the menu button",
        );
      });

      await check(`${at} menu Send an enquiry opens the form`, async () => {
        await menuButton.click();
        await menu.getByRole("link", { name: "Send an enquiry" }).click();
        await visible(form);
        await hidden(menu);
        samePage();
        await page.waitForTimeout(600); // a late menu clean-up must not take focus away
        assert.ok(
          await form.evaluate((el) => el.contains(document.activeElement)),
          "focus is inside the form",
        );
        await page.keyboard.press("Escape");
        await hidden(form);
        assert.equal(
          await page.evaluate(() => document.body.style.overflow),
          "",
          "page scrolls again",
        );
      });
    }

    await check(`${at} header is still visible after 1500px`, async () => {
      await page.evaluate(() => window.scrollTo(0, 1500));
      await page.waitForFunction(() => window.scrollY >= 1000);
      await page.waitForTimeout(500);
      const top = await header.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const hit = document.elementFromPoint(innerWidth / 2, box.top + 6);
        return el.contains(hit) ? box.top : null;
      });
      assert.equal(top, 0);
    });

    await check(`${at} footer has the heading, actions and links`, async () => {
      await visible(
        footer.getByRole("heading", { name: "Tell us what you make." }),
      );
      await visible(footer.getByRole("link", { name: "Book a call" }));
      await visible(footer.getByRole("link", { name: "Send an enquiry" }));
      const chat = footer.getByRole("link", { name: "WhatsApp" });
      assert.match(
        await chat.getAttribute("href"),
        /^https:\/\/wa\.me\/919426042923\?text=/,
      );
      assert.equal(await chat.getAttribute("target"), "_blank");
      assert.equal(await chat.getAttribute("rel"), "noopener noreferrer");
      await chat.evaluate((el) => {
        el.addEventListener("click", (e) => e.preventDefault()); // stay offline
        el.click();
      });
      assert.equal((await events(page, "whatsapp_click")).length, 1);
      assert.ok(
        await footer.locator('a[href="/saas-mvp-development"]').count(),
      );
      assert.ok(await footer.locator('a[href="/contact"]').count());
    });

    await check(`${at} no sideways scroll`, async () => {
      const [content, screen] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        innerWidth,
      ]);
      assert.ok(content <= screen, `${content} > ${screen}`);
    });

    await page.context().close();
  }
}

// Pop-ups over a scrolled page, with normal motion.
{
  const page = await open("/services", SIZES.desktop);
  const header = page.locator("header").first();
  await check("page and header stay put behind the booking pop-up", () =>
    staysPut(
      page,
      () => header.getByRole("link", { name: "Book a call" }).click(),
      page.getByRole("dialog", { name: "Book a call" }),
    ),
  );
  await page.context().close();
}
{
  const page = await open("/services", SIZES.desktop);
  const header = page.locator("header").first();
  await check("page and header stay put behind the form", () =>
    staysPut(
      page,
      () => header.getByRole("link", { name: "Send an enquiry" }).click(),
      page.getByRole("dialog", { name: "Get Started" }),
    ),
  );
  await page.context().close();
}
{
  const page = await open("/services", SIZES.phone);
  await check("page and header stay put behind the phone menu", () =>
    staysPut(
      page,
      () => page.getByRole("button", { name: "Open menu" }).click(),
      page.getByRole("dialog", { name: "Menu" }),
    ),
  );
  await page.context().close();
}
{
  const page = await open("/services", { width: 390, height: 440 });
  await check("a phone menu taller than the screen scrolls", async () => {
    await page.waitForFunction(() =>
      document.documentElement.classList.contains("lenis"),
    );
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await visible(menu);
    await page.mouse.move(195, 220);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(800);
    assert.ok((await menu.evaluate((el) => el.scrollTop)) > 0);
  });
  await page.context().close();
}
{
  const page = await open("/services", SIZES.phone);
  await check(
    "a menu link keeps the page locked during the change",
    async () => {
      await page.getByRole("button", { name: "Open menu" }).click();
      const menu = page.getByRole("dialog", { name: "Menu" });
      await visible(menu);
      const during = await menu
        .getByRole("link", { name: "About" })
        .evaluate(async (link) => {
          link.click();
          await new Promise((done) => setTimeout(done, 100));
          return {
            open: document.querySelector("#phone-menu").dataset.open,
            overflow: document.body.style.overflow,
          };
        });
      assert.deepEqual(during, { open: "false", overflow: "hidden" });
      await page.waitForURL("**/about");
      await page.waitForFunction(() => document.body.style.overflow === "");
    },
  );
  await page.context().close();
}

// The author page has content wider than a phone, which must stay cut off.
for (const path of ["/services", "/author/prashant-khuva"]) {
  for (const width of [320, 390, 1024, 1440]) {
    const page = await open(
      path,
      { width, height: 800 },
      { isMobile: width < 861 },
    );
    await check(`${path} has no sideways movement at ${width}px`, async () => {
      const result = await page.evaluate(() => {
        window.scrollTo(200, 0);
        const { scrollWidth, clientWidth } = document.documentElement;
        return { extra: scrollWidth - clientWidth, scrollX, innerWidth };
      });
      assert.deepEqual(result, { extra: 0, scrollX: 0, innerWidth: width });
    });
    await page.context().close();
  }
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
