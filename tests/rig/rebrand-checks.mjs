// Browser checks for the rebranded public pages. Start the rig first (mock-server.mjs, then start.sh).
// Usage: node tests/rig/rebrand-checks.mjs [base URL] [shared|home|pages|change]
// Without a part it runs everything. The parts can run side by side.
// Never submits a form. Every request to a host other than localhost is blocked.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = process.argv[2] || "http://localhost:3995";
const PART = process.argv[3];
const part = (name) => !PART || PART === name;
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
async function open(path, viewport, { intro = false, ...options } = {}) {
  const context = await browser.newContext({ viewport, ...options });
  context.setDefaultTimeout(8000);
  await context.route(
    (url) => !LOCAL.includes(url.hostname),
    (route) => route.abort(),
  );
  // The logo opening plays once per visit: only its own checks see it.
  if (!intro)
    await context.addInitScript(() => sessionStorage.setItem("intro", "1"));
  await context.addInitScript(() => {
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

if (part("shared")) {
  for (const path of ["/", "/services"]) {
    for (const [size, viewport] of Object.entries(SIZES)) {
      const at = `${path} ${size}:`;
      const page = await open(path, viewport);
      const header = page.locator("header").first();
      const footer = page.locator("footer").last();
      const headerBook = header.getByRole("link", { name: "Book a call" });
      const callDialog = page.getByRole("dialog", { name: "Book a call" });
      const form = page.getByRole("dialog", { name: "Send an enquiry" });
      const menu = page.getByRole("dialog", { name: "Menu" });
      const menuButton = header.getByRole("button", { name: /menu/i });
      // On phones the button is in the menu only.
      const book =
        size === "desktop"
          ? headerBook
          : menu.getByRole("link", { name: "Book a call" });
      const samePage = () => assert.equal(new URL(page.url()).pathname, path);

      await check(`${at} Book a call is at least 44px high`, async () => {
        if (size !== "desktop") {
          assert.equal(await headerBook.count(), 0);
          await menuButton.click();
        }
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
        await check(
          `${at} menu reads Work, Services, About, Blog`,
          async () => {
            assert.deepEqual(
              await header
                .getByRole("navigation")
                .getByRole("link")
                .allInnerTexts(),
              ["Work", "Services", "About", "Blog"],
            );
          },
        );

        await check(
          `${at} Send an enquiry opens and closes the form`,
          async () => {
            const link = header.getByRole("link", { name: "Send an enquiry" });
            await link.click();
            await visible(form);
            // The form itself, not a "call or form" choice first.
            await visible(form.getByRole("button", { name: "Next" }));
            assert.equal(await form.getByText("Book a call").count(), 0);
            assert.deepEqual(await form.getByRole("checkbox").allInnerTexts(), [
              "Websites",
              "Product catalogues",
              "Landing pages",
              "Web apps",
              "Software products",
              "Not sure yet",
            ]);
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
        await check(
          `${at} menu takes focus, Escape gives it back`,
          async () => {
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
                await menu.evaluate((el) =>
                  el.contains(document.activeElement),
                ),
                `focus left the menu after ${i + 1} tabs`,
              );
            }
            await page.keyboard.press("Escape");
            await hidden(menu);
            assert.ok(
              await menuButton.evaluate((el) => el === document.activeElement),
              "focus is back on the menu button",
            );
          },
        );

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

      await check(
        `${at} footer has the heading, actions and links`,
        async () => {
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
        },
      );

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

  for (const [path, black] of [
    ["/", ".journey"],
    ["/services", ".flow"],
  ]) {
    for (const [size, viewport] of Object.entries(SIZES)) {
      await check(
        `${path} ${size}: the header is black only over black sections`,
        async () => {
          const page = await open(path, viewport);
          const colours = async (selector, offset) => {
            await page.evaluate(
              ([s, o]) => {
                const el = document.querySelector(s);
                const top = el.getBoundingClientRect().top + scrollY;
                scrollTo({ top: top + o, behavior: "instant" });
              },
              [selector, offset],
            );
            await page.waitForTimeout(900);
            return page.evaluate(() => {
              const of = (s) => getComputedStyle(document.querySelector(s));
              return [of("header").backgroundColor, of("header svg").color];
            });
          };
          const white = ["rgb(255, 255, 255)", "rgb(17, 17, 17)"];
          const dark = [...white].reverse();
          assert.deepEqual(await colours("body", 0), white);
          assert.deepEqual(await colours(black, 200), dark);
          assert.deepEqual(await colours(black, -300), white);
          assert.deepEqual(await colours("footer.site-footer", 200), dark);
          await page.context().close();
        },
      );
    }
  }
  for (const [size, viewport] of Object.entries(SIZES)) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      await check(
        `${size}, motion ${reducedMotion}: the header opens on load and ends complete`,
        async () => {
          const page = await open("/", viewport, { reducedMotion });
          const names = () =>
            page.evaluate(() =>
              [...document.querySelectorAll(".site-header *")]
                .flatMap((el) => el.getAnimations())
                .map((a) => a.animationName)
                .filter((name) => name?.startsWith("nav-")),
            );
          await page.reload({ waitUntil: "commit" });
          await page.locator(".header-actions").waitFor({ state: "attached" });
          const started = await names();
          if (reducedMotion === "reduce") assert.deepEqual(started, []);
          else assert.ok(started.includes("nav-rise"), started.join());
          await page.waitForTimeout(2500);
          assert.deepEqual(await names(), []);
          const hiddenParts = await page
            .locator(".main-nav, .main-nav a, .header-actions > *")
            .evaluateAll(
              (all) =>
                all.filter((el) => {
                  // Chrome reports the first keyframe for parts this size hides.
                  if (!el.offsetParent) return false;
                  const css = getComputedStyle(el);
                  return css.opacity !== "1" || css.clipPath !== "none";
                }).length,
            );
          assert.equal(hiddenParts, 0);
          await page.context().close();
        },
      );
    }
  }
  await check("the menu highlight rests on the current page", async () => {
    const page = await open("/work", SIZES.desktop);
    const nav = page.getByRole("navigation", { name: "Main" });
    const spot = () =>
      nav.evaluate((el) => [
        el.hasAttribute("data-on"),
        parseFloat(el.style.getPropertyValue("--x")),
      ]);
    const left = (name) =>
      nav.getByRole("link", { name }).evaluate((el) => el.offsetLeft);
    const current = nav.locator('[aria-current="page"]');
    assert.deepEqual(await current.allInnerTexts(), ["Work"]);
    assert.deepEqual(await spot(), [true, await left("Work")]);
    await nav.getByRole("link", { name: "Blog" }).hover();
    assert.deepEqual(await spot(), [true, await left("Blog")]);
    await page.mouse.move(700, 600);
    assert.deepEqual(await spot(), [true, await left("Work")]);
    await nav.getByRole("link", { name: "About" }).click();
    await page.waitForURL("**/about");
    await page.mouse.move(700, 600);
    await page.waitForTimeout(1500);
    assert.deepEqual(await current.allInnerTexts(), ["About"]);
    assert.deepEqual(await spot(), [true, await left("About")]);
    await page.context().close();
  });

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
        page.getByRole("dialog", { name: "Send an enquiry" }),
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
      await check(
        `${path} has no sideways movement at ${width}px`,
        async () => {
          const result = await page.evaluate(() => {
            window.scrollTo(200, 0);
            const { scrollWidth, clientWidth } = document.documentElement;
            return { extra: scrollWidth - clientWidth, scrollX, innerWidth };
          });
          assert.deepEqual(result, { extra: 0, scrollX: 0, innerWidth: width });
        },
      );
      await page.context().close();
    }
  }
}

/* ── Homepage ── */

if (part("home")) {
  for (const [at, viewport] of Object.entries(SIZES)) {
    const home = await open("/", viewport);

    await check(
      `${at} first load shows the h1, nothing covers it`,
      async () => {
        const top = await home.evaluate(() => {
          const h1 = document.querySelector("h1");
          const r = h1.getBoundingClientRect();
          const y = r.top + r.height / 4;
          return h1.contains(
            document.elementFromPoint(r.left + r.width / 2, y),
          );
        });
        assert.ok(top);
      },
    );

    await check(`${at} at most four client images are downloaded`, async () => {
      const files = await home.evaluate(() => [
        ...new Set(
          performance
            .getEntriesByType("resource")
            .map((e) => decodeURIComponent(e.name))
            .filter((n) => n.includes("/images/clients/"))
            .map((n) => n.match(/clients\/(\w+)/)[1]),
        ),
      ]);
      assert.ok(files.length > 0 && files.length <= 4, files.join());
    });

    await check(
      `${at} three panels, right links, no clipped text`,
      async () => {
        const panels = home.locator("article.work-panel");
        assert.equal(await panels.count(), 3);
        const links = await panels
          .getByText("Visit website")
          .evaluateAll((all) => all.map((a) => [a.href, a.target]));
        assert.deepEqual(links, [
          ["https://max-kitchenware.vercel.app/", "_blank"],
          ["https://zeelmetal.in/", "_blank"],
          ["https://hotelleeplatinum.com/", "_blank"],
        ]);
        const clipped = await panels.evaluateAll((all) =>
          all.some((el) => el.scrollHeight > el.clientHeight + 1),
        );
        assert.equal(clipped, false);
      },
    );

    await check(`${at} panels stack while scrolling`, async () => {
      const last = home.locator("article.work-panel").last();
      await last.evaluate((el) => {
        const top = parseFloat(getComputedStyle(el).top);
        const y = el.getBoundingClientRect().top + scrollY - top;
        window.scrollTo({ top: y, behavior: "instant" });
      });
      await home.waitForTimeout(500);
      const tops = await home
        .locator("article.work-panel")
        .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
      assert.ok(
        tops[0] > 60 && tops[0] < tops[1] && tops[1] < tops[2],
        `${tops}`,
      );
      assert.ok(tops[2] - tops[0] < 60, `${tops}`);
      const scale = await home
        .locator("article.work-panel")
        .first()
        .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
      assert.ok(scale < 0.95, `scale ${scale}`);
    });

    await check(
      `${at} first question is open, others open on click`,
      async () => {
        const items = home.locator("#questions details");
        assert.equal(await items.first().getAttribute("open"), "");
        await items.nth(1).locator("summary").click();
        assert.equal(await items.nth(1).getAttribute("open"), "");
      },
    );

    await check(`${at} answers open and close smoothly`, async () => {
      const item = home.locator("#questions details").nth(2);
      const heights = (click) =>
        item.evaluate(async (el, press) => {
          const all = [];
          if (press) el.querySelector("summary").click();
          for (let t = performance.now(); performance.now() - t < 700; ) {
            all.push(el.offsetHeight);
            await new Promise(requestAnimationFrame);
          }
          return all;
        }, click);
      for (const open of [true, false]) {
        const all = await heights(true);
        const [low, high] = [Math.min(...all), Math.max(...all)];
        const between = all.filter((h) => h > low + 2 && h < high - 2);
        assert.ok(between.length >= 4, `${all}`);
        assert.equal(await item.evaluate((el) => el.open), open);
      }
    });

    await check(`${at} the website is built step by step`, async () => {
      const at = (part) =>
        home.evaluate(async (p) => {
          const scene = document.querySelector(".build");
          const stick = document.querySelector(".build-stick");
          const top = scene.getBoundingClientRect().top + scrollY;
          const run = scene.offsetHeight - stick.offsetHeight;
          const offset = parseFloat(getComputedStyle(stick).top);
          window.scrollTo({ top: top - offset + run * p, behavior: "instant" });
          await new Promise((done) => setTimeout(done, 1200));
          const active = [...scene.querySelectorAll("[data-active]")];
          const page = document
            .querySelector(".build-page")
            .getBoundingClientRect();
          const stage = document
            .querySelector(".build-stage")
            .getBoundingClientRect();
          return {
            steps: active.map((el) => el.querySelector("h3").textContent),
            textShown: active.every((el) => {
              const text = el.querySelector(".build-text");
              return (
                getComputedStyle(text).opacity === "1" &&
                getComputedStyle(text.closest("li > div")).opacity === "1" &&
                text.offsetHeight > 30
              );
            }),
            siteInside: page.bottom <= stage.bottom && page.top >= stage.top,
            held: Math.abs(stick.getBoundingClientRect().top - offset) < 2,
          };
        }, part);
      for (const [part, step, siteInside] of [
        [0.1, "Talk", false],
        [0.45, "Build", true],
        [0.65, "Review", true],
        [0.95, "Launch", true],
        [0.1, "Talk", false],
      ])
        assert.deepEqual(await at(part), {
          steps: [step],
          textShown: true,
          siteInside,
          held: true,
        });
    });

    await check(`${at} review buttons slide the row`, async () => {
      const row = home.getByRole("region", { name: "Client reviews" });
      const cards = await row.locator("figure").count();
      if (cards === 0) return;
      await row.scrollIntoViewIfNeeded();
      const next = home.getByRole("button", { name: "Next review" });
      const back = home.getByRole("button", { name: "Previous review" });
      await home.waitForTimeout(900);
      assert.equal(await back.isDisabled(), true);
      for (let i = 0; i <= cards && (await next.isEnabled()); i++) {
        await next.click();
        await home.waitForTimeout(800);
      }
      assert.equal(await next.isDisabled(), true);
      const seen = await row.evaluate((el) => {
        const last = el.lastElementChild.getBoundingClientRect();
        return last.left >= 0 && last.right <= innerWidth + 1;
      });
      assert.ok(seen);
      assert.equal(await back.isEnabled(), true);
    });

    await check(
      `${at} Leave a review opens the form, Escape closes`,
      async () => {
        await home.getByRole("button", { name: "Leave a review" }).click();
        const field = home.locator('textarea, input[type="email"]').first();
        await field.waitFor({ state: "visible" });
        await home.keyboard.press("Escape");
        await field.waitFor({ state: "hidden" });
      },
    );
    await home.context().close();
  }

  await check(
    "buttons stay at least 36px above the client screens",
    async () => {
      const page = await open("/", SIZES.desktop);
      for (const [width, height] of [
        [1440, 900],
        [1366, 650],
        [1024, 768],
        [1920, 960],
        [2560, 1300],
        [768, 1024],
        [390, 844],
        [360, 640],
      ]) {
        await page.setViewportSize({ width, height });
        const [gap, side] = await page.evaluate(() => [
          document.querySelector("[data-ring]").getBoundingClientRect().top -
            document.querySelector("[data-top-actions]").getBoundingClientRect()
              .bottom,
          document.documentElement.scrollWidth - innerWidth,
        ]);
        assert.ok(gap >= 36, `${width}x${height}: ${gap}px`);
        assert.ok(side <= 0, `${width}x${height}: ${side}px sideways`);
      }
      await page.context().close();
    },
  );

  await check(
    "reduced motion: no moving screens, no scaled panels",
    async () => {
      const page = await open("/", SIZES.desktop, { reducedMotion: "reduce" });
      const moving = await page.evaluate(
        () =>
          getComputedStyle(document.querySelector("[data-ring] > div"))
            .animationName,
      );
      assert.equal(moving, "none");
      await page.locator("#services").scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const scaled = await page
        .locator("article.work-panel")
        .evaluateAll((all) => all.some((el) => el.style.transform));
      assert.equal(scaled, false);
      await page.context().close();
    },
  );
}

if (part("home")) {
  // Phone browsers with their bars showing leave far less than the full screen height.
  for (const [width, height] of [
    [412, 924],
    [412, 700],
    [360, 648],
    [360, 560],
  ])
    await check(`${width}x${height}: project cards overlap`, async () => {
      const page = await open("/", { width, height });
      const cards = page.locator("article.work-panel");
      const boxes = () =>
        cards.evaluateAll((all) =>
          all.map((el) => {
            const box = el.getBoundingClientRect();
            return { top: box.top, bottom: box.bottom };
          }),
        );
      const second = cards.nth(1);
      const stop = await second.evaluate((el) =>
        parseFloat(getComputedStyle(el).top),
      );
      // The second card has just arrived: the first must be behind it, with its top still below the header.
      await second.evaluate((el, top) => {
        window.scrollBy({
          top: el.getBoundingClientRect().top - top - 200,
          behavior: "instant",
        });
      }, stop);
      await page.waitForTimeout(500);
      const [a, b] = await boxes();
      const all = JSON.stringify([a, b, stop]);
      assert.ok(a.bottom - b.top > 150, all);
      const header = await page
        .locator(".site-header")
        .evaluate((el) => el.getBoundingClientRect().bottom);
      assert.ok(a.top >= header, `first card under the header: ${all}`);
      const last = cards.last();
      await last.evaluate((el) => {
        const top = parseFloat(getComputedStyle(el).top);
        window.scrollBy({
          top: el.getBoundingClientRect().top - top + 40,
          behavior: "instant",
        });
      });
      await page.waitForTimeout(500);
      const end = (await boxes()).at(-1);
      assert.ok(end.bottom <= height, `last card cut: ${end.bottom}`);
      await page.context().close();
    });

  // Desktop Chrome has no browser bars that hide: svh is fixed to the height with the bars showing.
  for (const [width, bars, height] of [
    [360, 648, 648],
    [360, 648, 768],
    [390, 664, 797],
    [430, 739, 882],
  ])
    await check(
      `${width}x${height}, ${height - bars}px of browser bars hidden: the building scene is centred`,
      async () => {
        const page = await open("/", { width, height });
        await page.route(/\.css/, async (route) => {
          const response = await route.fetch();
          const body = (await response.text()).replace(
            /([\d.]+)svh/g,
            (_, n) => `${(n * bars) / 100}px`,
          );
          await route.fulfill({ response, body });
        });
        await page.reload({ waitUntil: "load" });
        await page.waitForTimeout(1500);
        const [above, below] = await page.evaluate(async () => {
          const find = (name) =>
            document.querySelector(name).getBoundingClientRect();
          const run = find(".build").height - find(".build-stick").height;
          const header = find(".site-header").height;
          window.scrollBy({
            top: find(".build").top - header + run * 0.95,
            behavior: "instant",
          });
          await new Promise((done) => setTimeout(done, 1200));
          return [
            find(".build-stage").top - find(".site-header").bottom,
            innerHeight - find(".build-steps").bottom,
          ];
        });
        assert.ok(
          above >= 10 && Math.abs(above - below) < 4,
          `${above} above, ${below} below`,
        );
        await page.context().close();
      },
    );

  await check("scrolling the top grows one screen to page width", async () => {
    const page = await open("/", SIZES.desktop);
    await page.waitForTimeout(1500);
    const state = () =>
      page.evaluate(() => {
        const boxes = [...document.querySelectorAll("[data-ring] img")].map(
          (img) => [img.getBoundingClientRect(), img.src],
        );
        const [box, src] = boxes.sort(
          ([a], [b]) =>
            Math.abs(a.left + a.width / 2 - innerWidth / 2) -
            Math.abs(b.left + b.width / 2 - innerWidth / 2),
        )[0];
        const stage = document
          .querySelector(".home-top-stage")
          .getBoundingClientRect();
        return {
          width: box.width,
          offCentre: Math.abs(box.left + box.width / 2 - innerWidth / 2),
          inside: box.top >= stage.top && box.bottom <= stage.bottom + 1,
          hotel: src.includes("hotel"),
          copy: getComputedStyle(document.querySelector(".home-top-copy"))
            .opacity,
        };
      });
    const scrollTo = async (part) => {
      await page.evaluate((k) => {
        const top = document.querySelector(".home-top");
        const stage = top.firstElementChild;
        window.scrollTo({
          top: (top.offsetHeight - stage.offsetHeight) * k,
          behavior: "instant",
        });
      }, part);
      await page.waitForTimeout(400);
      return state();
    };
    const end = await scrollTo(1);
    assert.ok(end.hotel && end.inside, JSON.stringify(end));
    assert.ok(end.width > 1100 && end.offCentre < 2, JSON.stringify(end));
    assert.equal(end.copy, "0");
    const back = await scrollTo(0);
    assert.ok(back.width < 700 && back.copy === "1", JSON.stringify(back));
    await page.context().close();
  });
}

if (part("review")) {
  await check("the review link stays out of search", async () => {
    const html = await (await fetch(`${BASE}/review`)).text();
    assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
    for (const file of ["/sitemap.xml", "/llms.txt", "/llms-full.txt"])
      assert.doesNotMatch(
        await (await fetch(BASE + file)).text(),
        /withmeteoric\.com\/review\b/,
      );
    // Google must be able to read the noindex.
    const robots = await (await fetch(`${BASE}/robots.txt`)).text();
    assert.doesNotMatch(robots, /\/review/);
  });
  for (const [size, viewport] of Object.entries(SIZES))
    await check(`${size}: a client can send a review`, async () => {
      const page = await open("/review", viewport);
      const send = page.getByRole("button", { name: "Send review" });
      const thanks = page.getByRole("heading", { name: "Thank you, Asha!" });
      await page.getByLabel("Your review").fill("Good work, and on time.");
      await page.getByLabel("Your name").fill("Asha Test");
      await page.getByLabel("Email").fill(`asha-${size}@example.com`);
      await send.click();
      assert.equal(await thanks.count(), 0, "a rating is needed");
      await page.getByRole("radio", { name: /^4 out of 5/ }).check();
      await send.click();
      await visible(thanks);
      const side = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.ok(side <= 0);
      await page.context().close();
    });
}

if (part("flow")) {
  for (const size of [SIZES.desktop, { width: 390, height: 844 }]) {
    for (const path of ["/", "/about", "/services", "/work", "/contact"]) {
      await check(
        `${path} ${size.width}px: the line starts short and ends in the footer`,
        async () => {
          const page = await open(path, size);
          await page.waitForTimeout(1200);
          const read = () =>
            page.evaluate(() => {
              const line = document.querySelector(".flow-line");
              const [base, drawn] = line.querySelectorAll("path");
              const end = base.getPointAtLength(1e9);
              const main = line.parentElement.getBoundingClientRect();
              const foot = document
                .querySelector(".site-footer")
                .getBoundingClientRect();
              const hero = document.querySelector(".home-top");
              return {
                underHero: hero
                  ? base.getPointAtLength(0).y +
                    main.top -
                    hero.getBoundingClientRect().bottom
                  : null,
                tip: getComputedStyle(line.querySelector(".flow-line-tip"))
                  .opacity,
                part:
                  parseFloat(drawn.style.strokeDasharray) /
                  base.getTotalLength(),
                gap: Math.abs(end.y + main.top - foot.top),
                stops: line.querySelectorAll("circle.is-on").length,
                all: line.querySelectorAll(".flow-line-stops circle").length,
                side: document.documentElement.scrollWidth - innerWidth,
              };
            });
          const start = await read();
          await page.evaluate(() =>
            scrollTo({ top: 1e6, behavior: "instant" }),
          );
          await page.waitForTimeout(1500);
          const end = await read();
          const all = JSON.stringify([start, end]);
          if (path === "/") {
            // The homepage hero has no line and no dot.
            assert.ok(start.underHero >= -1 && start.part === 0, all);
            assert.equal(start.tip, "0", all);
          } else {
            assert.ok(start.part > 0 && start.part < 0.6, all);
          }
          assert.ok(end.part > 0.99 && end.gap < 8, all);
          assert.ok(end.all > 0 && end.stops === end.all, all);
          assert.ok(end.side <= 0, all);
          await page.context().close();
        },
      );
    }
  }

  await check("long texts have no line", async () => {
    const page = await open("/privacy", SIZES.desktop);
    assert.equal(await page.locator(".flow-line[data-ready]").count(), 0);
    await page.context().close();
  });

  for (const reducedMotion of ["reduce", "no-preference"]) {
    await check(
      `step chart and panels end complete (${reducedMotion})`,
      async () => {
        for (const [path, area, parts] of [
          [
            "/services",
            ".flow",
            ".flow-text > *, .flow-choice text, .flow-site",
          ],
          [
            "/about",
            ".ways",
            ".way-you, .way-founder, .way-words li > *, .way-site span",
          ],
        ]) {
          const page = await open(path, SIZES.phone, { reducedMotion });
          const box = await page.locator(area).boundingBox();
          for (let y = box.y - 400; y < box.y + box.height; y += 250) {
            await page.evaluate(
              (top) => scrollTo({ top, behavior: "instant" }),
              y,
            );
            await page.waitForTimeout(120);
          }
          await page.waitForTimeout(3200);
          const faint = await page
            .locator(area)
            .evaluate(
              (el, sel) =>
                [...el.querySelectorAll(sel)]
                  .filter((n) => getComputedStyle(n).opacity !== "1")
                  .map((n) => n.textContent),
              parts,
            );
          assert.deepEqual(faint, [], path);
          await page.context().close();
        }
      },
    );
  }
}

if (part("home")) {
  for (const size of [
    SIZES.desktop,
    { width: 1366, height: 650 },
    { width: 900, height: 1100 },
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await check(
      `${size.width}x${size.height}: a search becomes an enquiry on the owner's phone`,
      async () => {
        const page = await open("/", size);
        await page.waitForTimeout(1200);
        const at = async (k) => {
          await page.evaluate((part) => {
            const box = document.querySelector(".journey");
            const start = box.getBoundingClientRect().top + scrollY;
            scrollTo({
              top: start + (box.offsetHeight - innerHeight) * part,
              behavior: "instant",
            });
          }, k);
          await page.waitForTimeout(1500);
          return page.evaluate(() => {
            const seen = (el) => {
              const b = el.getBoundingClientRect();
              return (
                b.left >= -1 &&
                b.right <= innerWidth + 1 &&
                b.bottom <= innerHeight + 1 &&
                b.top >= 0
              );
            };
            const find = (s) => document.querySelector(s);
            const active = [
              ...document.querySelectorAll(".journey-steps li[data-active]"),
            ];
            const words = active[0].getBoundingClientRect();
            const title = find(".journey h2").getBoundingClientRect();
            return {
              step: active.map((el) => el.querySelector("h3").textContent),
              fits:
                seen(active[0]) &&
                seen(find(".journey h2")) &&
                seen(find(".journey-note")),
              apart:
                words.top >= title.bottom - 1 &&
                words.bottom <=
                  find(".journey-note").getBoundingClientRect().top + 1,
              owner: seen(find(".journey-owner")),
              buyer: seen(find(".journey-buyer")),
              alert: getComputedStyle(find(".journey-alert")).opacity,
            };
          });
        };
        const titles = [
          "They search",
          "They find your product",
          "They message you",
          "You get the enquiry",
        ];
        for (const [i, k] of [0.16, 0.42, 0.68, 1].entries()) {
          const now = await at(k);
          const all = `${k} ${JSON.stringify(now)}`;
          assert.deepEqual(now.step, [titles[i]], all);
          assert.ok(now.fits && now.apart, all);
          assert.equal(now.owner, i === 3, all);
          assert.equal(now.alert, i === 3 ? "1" : "0", all);
          if (i < 3) assert.ok(now.buyer, all);
        }
        await page.context().close();
      },
    );
  }
  await check("reduced motion: the journey shows all four steps", async () => {
    const page = await open("/", SIZES.phone, { reducedMotion: "reduce" });
    const shown = await page
      .locator(".journey-steps li, .journey-alert, .journey-chat")
      .evaluateAll((all) =>
        all.map((el) => getComputedStyle(el).opacity).join(),
      );
    assert.equal(shown, "1,1,1,1,1,1");
    await page.context().close();
  });
}

if (part("pages")) {
  for (const [path, size] of [
    ["/", SIZES.desktop],
    ["/", { width: 390, height: 844 }],
    ["/work/max-kitchenware", SIZES.desktop],
    ["/services/landing-pages", SIZES.desktop],
  ]) {
    await check(
      `${path} ${size.width}px: everything is visible after scrolling`,
      async () => {
        const page = await open(path, size);
        await page.waitForTimeout(800);
        const height = await page.evaluate(() => document.body.scrollHeight);
        for (let y = 0; y < height; y += 500) {
          await page.evaluate(
            (top) => window.scrollTo({ top, behavior: "instant" }),
            y,
          );
          await page.waitForTimeout(80);
        }
        await page.waitForTimeout(1600);
        const hidden = await page.evaluate(() =>
          [...document.querySelectorAll("main .page-section *, footer h2 *")]
            // The building scene shows one step at a time; it has its own check.
            .filter((el) => !el.closest(".build, .ways"))
            .filter((el) => getComputedStyle(el).opacity === "0")
            .map((el) => el.className || el.tagName),
        );
        assert.deepEqual(hidden, []);
        const split = await page.locator("h2 > div").count();
        assert.equal(split, 0);
        await page.context().close();
      },
    );
  }

  for (const [size, viewport] of Object.entries(SIZES)) {
    await check(`${size}: article contents lead to the section`, async () => {
      const page = await open(
        "/blog/how-much-does-a-startup-website-cost",
        viewport,
      );
      const nav = page.locator(".article-nav");
      await page.evaluate(() =>
        window.scrollTo({ top: 1500, behavior: "instant" }),
      );
      await page.waitForTimeout(2000); // smooth scrolling is ready
      const bar = nav.locator("button");
      if (await bar.isVisible()) await bar.click();
      const link = nav.locator("a").nth(4);
      const id = (await link.getAttribute("href")).slice(1);
      await link.click();
      await page.waitForTimeout(2000);
      const [top, header] = await page.evaluate(
        (target) => [
          document.getElementById(target).getBoundingClientRect().top,
          document.querySelector(".site-header").getBoundingClientRect().bottom,
        ],
        id,
      );
      assert.ok(top > header && top < header + 120, `${top} ${header}`);
      assert.equal(
        await nav.locator("[aria-current]").getAttribute("href"),
        `#${id}`,
      );
      await page.context().close();
    });
  }

  await check("an early scroll is not thrown back to the top", async () => {
    const page = await open("/", { width: 390, height: 844 });
    await page.evaluate(() =>
      window.scrollTo({ top: 1200, behavior: "instant" }),
    );
    await page.waitForTimeout(2200);
    assert.ok((await page.evaluate(() => scrollY)) > 1100);
    await page.context().close();
  });

  await check("headings change when moving between projects", async () => {
    const page = await open("/work/zeel-metal", SIZES.desktop);
    const next = page.locator(".next-project");
    await next.scrollIntoViewIfNeeded();
    await next.click();
    await page.waitForURL(BASE + "/work/hotel-lee-platinum");
    await page.waitForTimeout(1500);
    assert.equal(await page.locator("h1").innerText(), "Hotel Lee Platinum");
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.context().close();
  });
}

/* ── Other pages ── */

if (part("pages")) {
  await check("Work shows four clients, own projects apart", async () => {
    const page = await open("/work", SIZES.desktop);
    assert.deepEqual(
      await page.locator("article.work-panel h3").allInnerTexts(),
      ["Max Kitchenware", "Zeel Metal", "Hotel Lee Platinum", "Let'em Know"],
    );
    assert.deepEqual(
      await page.locator(".big-rows .cover-link").allInnerTexts(),
      ["Habit Flow", "MegaBlog", "Mobile Preview Simulator"],
    );
    const own = await open("/work/megablog", SIZES.desktop);
    assert.match(await own.getByRole("note").innerText(), /not a client/);
    const client = await open("/work/lete-em-know", SIZES.desktop);
    assert.equal(await client.getByRole("note").count(), 0);
    for (const p of [page, own, client]) await p.context().close();
  });

  for (const size of [
    SIZES.desktop,
    { width: 1024, height: 640 },
    SIZES.phone,
    { width: 360, height: 640 },
  ]) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      await check(
        `${size.width}x${size.height}, motion ${reducedMotion}: the screen follows the service in view`,
        async () => {
          const page = await open("/services", size, { reducedMotion });
          const links = await page
            .locator(".shapes-list a")
            .evaluateAll((all) =>
              all.map((a) => [a.textContent, a.getAttribute("href")]),
            );
          assert.deepEqual(links, [
            ["Websites", "/services/startup-web-development"],
            ["Product catalogues", "/websites-for-manufacturers"],
            ["Landing pages", "/services/landing-pages"],
            ["Web apps", "/services/web-applications"],
          ]);
          for (let i = 0; i < 4; i++) {
            await page.evaluate((n) => {
              const text = document.querySelectorAll(".shapes-list li > div")[
                n
              ];
              const box = text.getBoundingClientRect();
              const line = innerWidth > 860 ? 0.5 : 0.72;
              scrollTo({
                top: scrollY + box.top + box.height / 2 - innerHeight * line,
                behavior: "instant",
              });
            }, i);
            await page.waitForTimeout(1400);
            const now = await page.evaluate((n) => {
              const text = document
                .querySelectorAll(".shapes-list li > div")
                [n].getBoundingClientRect();
              const screen = document
                .querySelector(".shapes-screen")
                .getBoundingClientRect();
              const hold = document
                .querySelector(".shapes-hold")
                .getBoundingClientRect();
              const bar = document
                .querySelector(".site-header")
                .getBoundingClientRect().bottom;
              return {
                step: document.querySelector(".shapes-screen").dataset.step,
                seen:
                  text.top >= bar &&
                  text.bottom <= innerHeight &&
                  screen.top >= bar &&
                  screen.bottom <= innerHeight,
                apart: text.right <= hold.left || text.top >= hold.bottom,
              };
            }, i);
            assert.deepEqual(
              now,
              { step: String(i), seen: true, apart: true },
              `service ${i + 1}`,
            );
          }
          await page.context().close();
        },
      );
    }
  }

  const PAGES = [
    "/work",
    "/work/max-kitchenware",
    "/websites-for-manufacturers",
    "/services/landing-pages",
    "/web-app-development",
    "/about",
    "/contact",
    "/booking",
    "/blog",
    "/blog/mongodb-vs-postgresql-for-saas",
    "/privacy",
    "/terms",
    "/editorial-policy",
    "/maintenance",
    "/no-such-page",
  ];
  await Promise.all(
    [0, 1].map(async (half) => {
      for (const path of PAGES.filter((_, i) => i % 2 === half)) {
        const page = await open(path, { width: 360, height: 740 });
        await check(`${path}: one h1, pictures load, fits 360px`, async () => {
          assert.equal(await page.locator("h1").count(), 1);
          const height = await page.evaluate(() => document.body.scrollHeight);
          for (let y = 0; y < height; y += 600) {
            await page.evaluate((top) => window.scrollTo(0, top), y);
            await page.waitForTimeout(60);
          }
          await page.waitForFunction(() =>
            [...document.querySelectorAll("img")].every(
              (img) => img.complete && img.naturalWidth > 0,
            ),
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
            0,
          );
          // The page hides sideways overflow, so look at the buttons themselves.
          assert.deepEqual(
            await page
              .locator("main .btn-brand")
              .evaluateAll((buttons) =>
                buttons
                  .filter(
                    (b) =>
                      b.getBoundingClientRect().right >
                      b.parentElement.getBoundingClientRect().right + 1,
                  )
                  .map((b) => b.textContent),
              ),
            [],
          );
        });
        await page.context().close();
      }
    }),
  );

  await check("every blog filter shows posts", async () => {
    const page = await open("/blog", SIZES.desktop);
    const filters = page.locator("main button[aria-pressed]");
    const all = await page.locator(".post-card").count();
    assert.equal(await filters.count(), 6);
    for (let i = 1; i < 6; i++) {
      await filters.nth(i).click();
      const shown = await page.locator(".post-card").count();
      assert.ok(shown > 0 && shown < all, `filter ${i} shows ${shown}`);
      assert.equal(
        await page.locator('main button[aria-pressed="true"]').count(),
        1,
      );
    }
    await page.evaluate(() => scrollTo({ top: 1500, behavior: "instant" }));
    await filters.nth(0).click();
    await page.waitForTimeout(1500);
    const top = await page
      .locator(".post-card")
      .first()
      .evaluate((card) => card.getBoundingClientRect().top);
    assert.ok(top > 80 && top < 300, `first article at ${top}`);
    await page.context().close();
  });

  await check("page not found links to Contact", async () => {
    const page = await open("/no-such-page", SIZES.desktop);
    await page.locator('main a[href="/contact"]').waitFor();
    await page.context().close();
  });
}

/* ── Logo opening ── */

if (part("change")) {
  const lifted = (page) =>
    page.locator("[data-preloader]").waitFor({ state: "hidden" });

  await check("logo opening plays once, then the page scrolls", async () => {
    const page = await open("/", SIZES.desktop, { intro: true });
    await lifted(page);
    await page.waitForFunction(() => document.body.style.overflow === "");
    const h1 = page.locator("h1");
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector("h1")).opacity === "1",
    );
    assert.ok(await h1.isVisible());
    await page.reload();
    assert.equal(await page.locator("[data-preloader]").isVisible(), false);
    await page.context().close();
  });

  await check("reduced motion: no logo opening", async () => {
    const page = await open("/", SIZES.desktop, {
      intro: true,
      reducedMotion: "reduce",
    });
    assert.equal(await page.locator("[data-preloader]").isVisible(), false);
    await page.context().close();
  });

  await check("no scripts: no logo opening over the page", async () => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(BASE + "/services");
    assert.equal(await page.locator("[data-preloader]").isVisible(), false);
    await context.close();
  });
}

/* ── Curved page change ── */

if (part("change")) {
  const menu = (page, name) =>
    page.locator("header").getByRole("link", { name, exact: true });

  /** The sheet is gone, the page scrolls again and the right page is showing. */
  async function settled(page, path) {
    await page.waitForURL(BASE + path, { timeout: 30000 });
    await page.waitForFunction(
      () =>
        document.querySelector("[data-curtain]").dataset.state === "open" &&
        document.body.style.overflow === "",
      null,
      { timeout: 5000 },
    );
    assert.equal(new URL(page.url()).pathname, path);
  }

  await check("page change covers, then uncovers the new page", async () => {
    const page = await open("/", SIZES.desktop);
    await menu(page, "Services").click();
    await page.waitForFunction(
      () => document.querySelector("[data-curtain]").dataset.state !== "open",
    );
    await settled(page, "/services");
    assert.ok(await page.locator("h1").first().isVisible());
    await page.context().close();
  });

  await check("a fast second click wins", async () => {
    const page = await open("/", SIZES.desktop);
    await menu(page, "Work").click();
    await page.waitForTimeout(100);
    // The sheet is over the menu, so send the click straight to the link.
    await menu(page, "About").dispatchEvent("click", { button: 0 });
    await settled(page, "/about");
    await page.context().close();
  });

  await check(
    "Back during a page change never leaves the sheet up",
    async () => {
      const page = await open("/", SIZES.desktop);
      await menu(page, "Work").click();
      await settled(page, "/work");
      await menu(page, "About").click();
      await page.waitForTimeout(150);
      await page.evaluate(() => history.back());
      await settled(page, "/");
      await page.context().close();
    },
  );

  await check("reduced motion: page changes without the sheet", async () => {
    const page = await open("/", SIZES.desktop, { reducedMotion: "reduce" });
    await page.evaluate(() => {
      window.sheetSeen = false;
      new MutationObserver(() => (window.sheetSeen = true)).observe(
        document.querySelector("[data-curtain]"),
        { attributes: true },
      );
    });
    await menu(page, "Services").click();
    await settled(page, "/services");
    assert.equal(await page.evaluate(() => window.sheetSeen), false);
    await page.context().close();
  });
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
