# Rebrand Part 1: Brand Base and Homepage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the public site its new brand (colours, font, logo, header, footer, page change) and the approved new homepage, on the `rebrand` branch.

**Architecture:** Replace pages in place. Existing CSS variables in `src/index.css` keep their names and get new values, so pages not yet redesigned take the new colours and font without edits. Homepage words live in typed data files that tests can check. Homepage sections are server components; only the moving top is a client component.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind CSS v4, GSAP (already installed), `node --test`, Playwright (already installed).

**Spec:** `docs/superpowers/specs/2026-12-29-website-rebrand-design.md`, build steps 1 and 2. Steps 3 to 9 get their own plans.

**Visual reference:** `.tmp/home3/build.py` (source) and `.tmp/home3/index.html` (version 3, accepted 2026-12-30). Tasks 1 to 4 were written against the first draft in `.tmp/home/`. Port its sizes, spacing and breakpoints. `.tmp` is git-ignored, so it exists only on the owner's computer.

## Global Constraints

- Work only on `rebrand`. Nothing merges to `main`. Do not push without the owner's go-ahead.
- Commit messages carry no AI attribution.
- Run Prettier on every file touched, then `npx prettier --check` on the same files.
- No new dependency. Temporary files stay in `.tmp/`.
- Colours: `#111111`, `#4a4a4a`, `#2b2b2b`, `#d9d9d9`, `#ececec`, `#f3f3f2`, `#ffffff`. Only client panels use other colours: Max `#0f2747`, Zeel `#dd7a3c`, Hotel `#f1e8da`.
- Bricolage Grotesque through `next/font/google`, weights 400, 500, 600. Headings: 500, -0.03em, line height 1.06, sentence case (Task 5 changes them from the 600 set in Task 2); homepage top and page ending use -0.035em and line height 1. Body: 18px, 17px on phones, line height 1.5. New components use no text below 15px.
- Radius: 28px panels, 14px screenshots, full for buttons. Page width 1360px; side space 32px, 18px on phones.
- Only the confirmed promises in the spec may appear. No numbers or timelines. Reviews come only from approved records in the admin panel and are never edited, invented or hard-coded.
- WhatsApp number: `919426042923`. Main action: `Book a call` (Cal.com pop-up). Second: `Send an enquiry` (form). WhatsApp is only a small text link in the footer and on Contact, never a main button.
- Light theme only. WCAG 2.2 AA. Main actions are at least 44px high.
- `.env.local` may point at live services. Never submit a lead, review or booking form while testing.

## Review Focus

- **Short laptop screens (1366×650) and 360px phones:** client screens never touch the buttons, and nothing scrolls sideways. Pinned in Task 5.
- **Sticky panels on a screen shorter than the panel:** the bottom of a panel must stay readable. Pinned in Task 6.
- **JavaScript slow or off:** all homepage text and links are visible. Pinned in Task 6.
- **Fast second click or Back during the page change:** the black sheet never stays on screen. Pinned in Task 4.
- **Visitor arrives with a query string:** private or tracking values never enter the WhatsApp message. Pinned in Task 1.

## File Structure

| File                                                                 | Responsibility                                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/lib/wa-link.ts` (new)                                           | Builds the WhatsApp link                                                                               |
| `src/data/home.ts` (new)                                             | Homepage projects, offers, audiences and steps                                                         |
| `src/components/ui/ContactActions.tsx` (new)                         | Book a call, Send an enquiry and the small WhatsApp link, with click tracking                          |
| `src/components/sections/home/*.tsx` (new)                           | `ClientRing`, `HomeTop`, `ProjectPanels`, `Offers`, `Statement`, `Questions`, `Reviews`, `LeaveReview` |
| `src/components/sections/Logo.tsx`                                   | Inline Crest logo                                                                                      |
| `src/components/layout/Navbar.tsx`, `Footer.tsx`, `RouteCurtain.tsx` | Rewritten looks; existing behaviour stays                                                              |
| `tests/home-content.test.mjs` (new)                                  | Words, promises and WhatsApp link                                                                      |
| `tests/rig/rebrand-checks.mjs` (new)                                 | Browser checks: `node tests/rig/rebrand-checks.mjs [baseUrl]`, default `http://localhost:3000`         |

---

### Task 1: WhatsApp link and homepage words

**Files:**

- Create: `src/lib/wa-link.ts`, `src/data/home.ts`, `tests/home-content.test.mjs`
- Modify: `src/data/organization.ts`, `src/data/types.ts` (`OrganizationDetails`), `src/data/faqs.ts` (`homeFaqs`)

**Interfaces:**

- Produces: `waLink(number: string, pathname?: string): string`
- Produces: `organization.whatsappNumber: string`
- Produces: `homeProjects: HomeProject[]`, `homeOffers`, `homeAudiences`, `homeSteps` with
  `HomeProject = { id: "max" | "zeel" | "hotel"; name: string; kind: string; text: string; features: string[]; url: string; status: "Live" | "Under development"; caseHref?: string; background: string; color: string }`,
  `homeOffers: { title: string; text: string }[]`, `homeSteps` with the same shape, and
  `homeAudiences: { title: string; text: string; href?: string }[]` (no `href` means it opens the enquiry form)

- [ ] **Step 1: Record the baseline.** Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Tests were 708 passing on 2026-12-29. Note any existing lint, type or build failure so it is not blamed on this work.

- [ ] **Step 2: Write the failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { waLink } from "../src/lib/wa-link.ts";
import { homeProjects, homeSteps, homeAudiences } from "../src/data/home.ts";
import { homeFaqs } from "../src/data/faqs.ts";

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

test("audiences: hotels open the hotel project, others have no dead link", () => {
  assert.equal(homeAudiences[1].href, "/work/hotel-lee-platinum");
  assert.equal(homeAudiences[0].href, undefined);
});
```

- [ ] **Step 3: Run** `node --test tests/home-content.test.mjs`. Expected: FAIL, module not found.

- [ ] **Step 4: Implement.** Copy the words from `W`, `S`, `P`, `Q` and the "Who we build for" cards in `.tmp/home/build.py`. `homeFaqs` becomes the four questions in `Q`. Manufacturers has no `href` until its page exists in Part 3. `hotel.caseHref` is `/work/hotel-lee-platinum`; Max and Zeel get theirs in Part 2. Data files import types only, so `node --test` can load them.

- [ ] **Step 5: Run** the test again. Expected: PASS. Run `npm run typecheck`. Expected: no new errors.

- [ ] **Step 6: Commit** `feat: add WhatsApp link and new homepage content`

### Task 2: Colours, font, logo and icons

**Files:**

- Modify: `src/index.css:1-85`, `app/layout.tsx`, `src/components/sections/Logo.tsx`, `src/data/organization.ts` (`logo`), `public/site.webmanifest`
- Replace: `public/favicon.svg`, `public/favicon.ico`, `public/favicon-96x96.png`, `public/apple-touch-icon.png`, both `public/web-app-manifest-*.png`
- Create: `public/brand/meteoric-logo.svg`, `meteoric-logo-white.svg`, `meteoric-mark-512.png`
- Delete: `src/components/layout/ThemeToggle.tsx`
- Test: `tests/home-content.test.mjs`

**Interfaces:**

- Produces: `Logo({ className?: string; light?: boolean; intro?: boolean })`. Keep today's odd meaning, because the admin sidebar uses it: `light` means black logo for a light background; without it the logo is white. Group classes for motion: `.crest-top`, `.crest-band`, `.crest-word`.
- Produces: CSS variables `--ink --ink-soft --on-dark --line --mist --fog --paper`; Tailwind classes `text-ink`, `bg-mist` and so on through `@theme`; class `.wrap-page` (1360px, 32px or 18px sides); class `.btn-brand` with `.is-light` and `.is-inverse`.

- [ ] **Step 1: Write the failing test.** Read the files as text and assert:

```js
test("brand: light only, new font, new logo", () => {
  const css = read("src/index.css");
  const layout = read("app/layout.tsx");
  assert.match(css, /--ink:\s*#111111/);
  assert.doesNotMatch(css, /\[data-theme="dark"\]/);
  assert.match(layout, /Bricolage_Grotesque/);
  assert.doesNotMatch(layout, /switzer|Inter\(/i);
  assert.doesNotMatch(read("src/components/sections/Logo.tsx"), /new-meteoric/);
});
```

- [ ] **Step 2: Run it.** Expected: FAIL.

- [ ] **Step 3: Implement the tokens.** Map the old names: `--bg-primary`, `--bg-secondary`, `--card-bg` to paper; `--bg-surface`, `--section-alt` to fog; `--bg-elevated` to mist; `--text-primary`, `--accent` to ink; `--text-secondary`, `--text-muted` to ink-soft; `--border-color` to line; `--footer-bg` to ink; `--grain-opacity` to 0. Point `--font-primary`, `--font-secondary` and `--font-tertiary` at `--font-bricolage`. Leave everything from `[data-admin]` down unchanged.

- [ ] **Step 4: Implement the logo and icons.** Inline the outlined paths of `.tmp/logo/final/meteoric-logo.svg` with `fill="currentColor"`, `role="img"`, `aria-label="Meteoric"`. Tab icons come from `meteoric-mark-app-icon.svg` (white Crest on a black rounded square), because the plain black icon disappears on dark tabs. Set manifest and theme colour to `#111111`, and the manifest description to "Websites for manufacturers, hotels and growing businesses". `organization.logo` becomes `/brand/meteoric-mark-512.png`. Keep `m.png` and `new-meteoric-*.svg`; PDFs and emails use old files until Part 7.

- [ ] **Step 5: Verify.** Test passes. Run the dev server and view `/login`, `/oauth/consent`, `/services`, `/blog`. Expected: readable text, no white on white, logo visible. View the tab icon in a dark browser.

- [ ] **Step 6: Commit** `feat: add rebrand colours, font, logo and icons`

### Task 3: Header, footer and contact buttons

**Files:**

- Create: `src/components/ui/ContactActions.tsx`, `tests/rig/rebrand-checks.mjs`
- Modify: `src/components/layout/Navbar.tsx`, `src/components/layout/Footer.tsx`, `src/data/navigation.ts`, `src/index.css` (remove `.pill-nav` and `body:has(#home) header` rules)

**Interfaces:**

- Consumes: `waLink`, `organization.whatsappNumber`, `Logo`, `.btn-brand`, `.wrap-page`
- Produces, all taking `{ location: string; className?: string; children?: ReactNode }`:
  - `BookCallButton`: link to `/booking` that opens the Cal.com pop-up with `openCalModal()` instead, and sends `booking_click` exactly once
  - `EnquiryButton`: link to `/contact` that opens the form with `openRequestModal()` instead, and sends `enquiry_click`
  - `WhatsAppLink`: text link from `waLink`, new tab, `rel="noopener noreferrer"`, sends `whatsapp_click`
  - The first two carry `data-no-curtain` so the page change does not run, and leave Ctrl, Shift and middle clicks alone
  - Default labels: `Book a call`, `Send an enquiry`, `WhatsApp`
- Produces: header height variable `--header-h` (82px desktop, 72px phone), used by Task 6
- Produces: browser script with a `check(name, fn)` helper; exits 1 when any check fails

- [ ] **Step 1: Write the failing browser checks** for `/` and `/services` at 1440×900 and 390×844:
  - `Book a call` in the header is visible and at least 44px high at both sizes; clicking it opens the Cal.com pop-up without leaving the page
  - `Send an enquiry` (desktop header, phone menu) opens the form; Escape closes it. Never submit it
  - The desktop menu reads exactly `Work, Services, About, Blog`
  - The phone menu opens, moves focus inside, closes with Escape, and returns focus to its button
  - After scrolling 1500px the header is visible
  - The footer has the heading `Tell us what you make.`, `Book a call`, `Send an enquiry`, a small WhatsApp link to `wa.me/919426042923`, and a link to `/saas-mvp-development`
  - `document.documentElement.scrollWidth <= innerWidth`

- [ ] **Step 2: Run** `npm run dev`, then `node tests/rig/rebrand-checks.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement the header.** One sticky header replaces the header plus two floating pills; it gets a `--line` bottom border after scrolling. Keep from the current file: the focus trap, Escape, scroll lock, reduced-motion paths, and `registerRequestModal` with `RequestModal`, because the Contact page opens that form. Phone menu: links, `Send an enquiry`, `Book a call`. The logo plays its intro once on first load with `intro`: port keyframes `ia`, `ib`, `up` from `.tmp/logo/crest-motion.html`, run once for 1.2s, off with reduced motion.

- [ ] **Step 4: Implement the footer.** Black, with the curved top from `.end` in the draft. Remove the "ship your next product" text, big wordmark, `cta-bg.webp` and grid lines. Keep the link columns and social links. `Contact` moves out of the header into the footer.

- [ ] **Step 5: Run the checks again.** Expected: all pass.

- [ ] **Step 6: Commit** `feat: add new header, footer and contact buttons`

### Task 4: Curved page change, no loading screen

**Files:**

- Modify: `src/components/layout/RouteCurtain.tsx`, `app/client-layout.tsx`, `src/index.css` (remove `preload-glow`)
- Delete: `src/components/layout/Preloader.tsx`
- Test: `tests/rig/rebrand-checks.mjs`

**Interfaces:**

- Produces: `[data-curtain]` on the sheet, with `data-state="open" | "covered"`

- [ ] **Step 1: Write the failing browser checks:**
  - On first load of `/`, the `h1` is visible within 1.5s and no full-screen layer covers it (`document.elementFromPoint` at the `h1` centre is inside the `h1`)
  - Clicking `Services` shows the Services `h1`, and `data-state` is `open` within 3s
  - Clicking `Work` then `About` 100ms later ends with `data-state="open"` and page scrolling unlocked
  - Pressing Back 150ms after a menu click ends the same way
  - With reduced motion, the page changes and the sheet never becomes visible

- [ ] **Step 2: Run them.** Expected: the first-load and `data-state` checks FAIL.

- [ ] **Step 3: Implement.** Keep the click handling, safety timer, Back handling and scroll lock. Replace the look: one `#111` sheet using the path `M0 25Q50 -10 100 25V150Q50 115 0 150Z` (viewBox `0 0 100 150`, height 150%, top -25%), moving from `translateY(100%)` to `0`, then to `translateY(-100%)`. Remove the glow, noise, streak and line. Cover 0.32s, reveal 0.34s, and replace the 280ms wait with 0. If the next page takes over 0.4s, show the white Crest mark.

- [ ] **Step 4: Run all checks.** Expected: PASS.

- [ ] **Step 5: Commit** `feat: replace loading screen with a curved page change`

### Task 5: Homepage top with moving client screens

**Files:**

- Create: `src/components/sections/home/ClientRing.tsx`, `src/components/sections/home/HomeTop.tsx`, `public/images/clients/{max,shop,zeel,hotel}.jpg` (from `.tmp/home3/img/`)
- Modify: `src/components/pages/Home.tsx`, `src/components/layout/Footer.tsx` (heading look only), `src/index.css` (heading rule; remove `#home { margin-top: -72px }`)
- Test: `tests/rig/rebrand-checks.mjs`

**Interfaces:**

- Consumes: `BookCallButton`, `EnquiryButton`
- Produces: `HomeTop()` (server) and `ClientRing()` (client); `[data-ring]` holds the images

- [ ] **Step 1: Write the failing browser checks** at 360×640, 390×844, 1024×768, 1366×650, 1440×900, 1512×730, 1890×913 and 2560×1300:
  - Port the gap measurement from `.tmp/home/gap.cjs`: over 40 animation positions, the smallest space between the buttons and any visible screen is at least 36px
  - No sideways scroll
  - The pause button, named `Pause moving images`, is at least 44px, stops the animation, and becomes `Play moving images`
  - With reduced motion the ring is still and the pause button is hidden
  - After scrolling the top out of view, the animation `playState` is `paused`; it runs again on return unless the visitor paused it
  - At most 4 different image files are downloaded for the 48 ring images
  - The heading is below the header, not under it, at every size

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** First change the shared heading rule and the footer ending to the new heading values. Then port `.hero`, `.copy`, `.ring` and `.turn` from the draft exactly, including `--w`, `--h`, `--r`, the 7.5 degree step and 520s turn. No dome. Order of screens: max, hotel, shop, zeel, repeated twelve times. The ring is `aria-hidden`; the pause button is outside it, at the bottom right. All images use the same `sizes` so the browser reuses four files. Words: heading "A website as solid as your business."; text "We design and build websites for manufacturers, hotels and growing businesses, so buyers can see what you do and message you."; buttons `Book a call` (black) and `Send an enquiry` (`#f3f3f2`).

- [ ] **Step 4: Run all checks,** then look at screenshots of 390, 1366 and 1890 beside the draft. Expected: PASS and the same look.

- [ ] **Step 5: Commit** `feat: add homepage top with moving client websites`

### Task 6: Homepage sections, search text and clean-up

**Files:**

- Create: `ProjectPanels.tsx`, `Offers.tsx`, `Statement.tsx` (statement and steps), `Questions.tsx` in `src/components/sections/home/`
- Modify: `src/components/pages/Home.tsx`, `app/(marketing)/page.tsx`, `src/lib/seo/config.ts`, `src/data/organization.ts` (`description`), `src/data/home.ts` and `types.ts` (remove `homeAudiences`, `HomeAudience` and `features`), `package.json`
- Delete: `Hero`, `HeroScene`, `StatsBar`, `ManifestoSection`, `ServicesSection`, `Projects`, `ProcessSection`, `FeaturedGuides` in `src/components/sections/`, and `src/data/process-steps.ts`
- Test: `tests/home-content.test.mjs`, `tests/rig/rebrand-checks.mjs`

**Interfaces:**

- Consumes: `homeProjects`, `homeOffers`, `homeSteps`, `homeFaqs`, `--header-h`

- [ ] **Step 1: Write the failing checks.** Browser:
  - Section headings appear in this order: `Built for real businesses`, `What your website can do`, the statement starting `You talk to the person who builds it.`, `What clients say` (when reviews exist), `Good questions`. `Who we build for` is absent
  - The intro reads `Open their websites and try them.` with no client count, because there are more clients than panels
  - There are three panels. Each has `Visit website` opening in a new tab; only the hotel also has `See the project`
  - At 1440×900, scrolling to the third panel leaves the second one stuck below the header, and the header does not cover any panel heading
  - While the second panel covers the first, the first is scaled below 1; with reduced motion no panel is scaled
  - Panels are sticky only where a whole panel fits below the header: sticky at 1440×900, 1366×650 and 390×844; `position: relative` at 1366×600 and 360×640
  - Each panel shows its whole computer screen and nothing overlaps it
  - Statement words end at `#111111` once the statement is in the middle of the screen; with reduced motion, or without scroll-driven animation support, they are `#111111` from the start. Screen readers get one normal sentence, not separate words
  - With JavaScript off, every section heading, client name and answer is present and visible, and `Book a call` and `Send an enquiry` are links to `/booking` and `/contact`. Only the first question is open; closed answers open with a click because they use `<details>`
  - The page has exactly one `h1`

  Data: `SITE_TITLE` is `Meteoric | Websites for manufacturers, hotels and small businesses`; `DEFAULT_DESCRIPTION` is `Meteoric designs and builds websites for manufacturers, hotels and small businesses. Show your products, get found on Google and get enquiries on WhatsApp.`

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** Port `.case`, `.rows`, `.lit`, `.how` and `.qa` from the draft. Panels: `position: sticky` only at `(min-width: 861px) and (min-height: 620px)` or `(max-width: 860px) and (min-height: 740px)`, with the draft's `top`, height and scale. `Under development` shows on Max only; `Live` is not printed. The scale uses one small client script, passive and limited to one update per frame. Remove `PopularServices` and the page's old description from `app/(marketing)/page.tsx`; the footer still links to those pages. The question structured data keeps using `homeFaqs`.

- [ ] **Step 4: Clean up.** Delete the listed files. Keep `TestimonialsSection` and `ReviewFormModal`; Task 7 handles them. Confirm with `grep -rnE "@react-three|postprocessing|n8ao|from \"three" src app` that nothing is left, then uninstall `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `postprocessing`, `n8ao` and any `@types/three`.

- [ ] **Step 5: Run** the data test, browser checks, `npm run typecheck` and `npm run build`. Expected: all pass.

- [ ] **Step 6: Commit** `feat: build the new homepage and remove the old sections`

### Task 7: Client reviews

**Files:**

- Create: `src/components/sections/home/Reviews.tsx`, `src/components/sections/home/LeaveReview.tsx`, `tests/reviews.test.mjs`
- Modify: `src/data/testimonials.ts`, `src/components/pages/Home.tsx`, `app/(marketing)/page.tsx`, `src/components/sections/ReviewFormModal.tsx` (look only)
- Delete: `src/components/sections/TestimonialsSection.tsx`, and `FaqAccordion.tsx` if nothing else imports it
- Test: `tests/rig/rebrand-checks.mjs`, `tests/rig/mock-server.mjs`

**Interfaces:**

- Consumes: `getApprovedReviews()` from `src/lib/actions.ts` (approved only, never returns emails), `mapReviewRow`, `ReviewFormModal({ open, onClose })`
- Produces: `Reviews({ reviews: Testimonial[] })` (server), `LeaveReview()` (client)

**Why the loading changes:** `getInitialReviews` in `Home.tsx` reads with the public key. On 2026-12-29 the live page carried `initialReviews: []` although three reviews were approved, so reviews appear only after JavaScript runs.

- [ ] **Step 1: Write the failing tests.** In `tests/reviews.test.mjs`:

```js
const row = { name: "A", rating: 5, content: '"Great work."' };

test("one pair of quote marks typed by the client is not shown twice", () => {
  assert.equal(mapReviewRow(row).quote, "Great work.");
});

test("quote marks inside the text stay", () => {
  const content = 'They said "yes" and did it.';
  assert.equal(mapReviewRow({ ...row, content }).quote, content);
});
```

Browser, using the mock server with reviews and without:

- With three approved reviews, all three full texts are in the page with JavaScript off
- With four, only the newest three show
- With none, or when the database fails, the page loads and the heading `What clients say` is absent, but `Leave a review` is still there
- A 900-character review does not overflow at 360px
- No reviewer email appears anywhere in the page source
- `Leave a review` opens the form, Escape closes it, focus returns to the button. Do not submit it

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** `Home.tsx` calls `getApprovedReviews()` on the server and the page sets `export const revalidate = 300`. Cards sit between the steps and `Good questions`: `mist` background, 28px radius, the quote at 22px, then name, role and company. The newest review is the wide card. No moving rows, repeated cards, star totals or badges. No review structured data, matching the rule in `src/lib/seo/jsonLd.ts:18`.

- [ ] **Step 4: Run** all tests and browser checks. Expected: PASS.

- [ ] **Step 5: Commit** `feat: show approved client reviews on the new homepage`

### Task 8: Final check of Part 1

- [ ] **Step 1:** Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Expected: nothing worse than the Task 1 baseline.
- [ ] **Step 2:** Run `npm run start` and the browser checks against the production build. Expected: PASS.
- [ ] **Step 3:** Run Lighthouse on `/` with the phone profile. Targets: LCP under 2.5s, CLS under 0.1, accessibility 95 or more. Lighthouse cannot measure INP, so use Total Blocking Time under 200ms. Fix misses before going on.
- [ ] **Step 4:** Run the claude-seo page, technical and schema checks on the homepage. Fix real problems.
- [ ] **Step 5:** View `/`, `/services`, `/work`, `/blog`, `/contact` and `/login` at 390px and 1440px. Pages not yet redesigned may look plain, but nothing may be broken or unreadable.
- [ ] **Step 6:** Commit fixes, then show the owner the homepage at `http://localhost:3000`. Part 2 starts after their review.

## Later parts

| Part | Covers                                                       |
| ---- | ------------------------------------------------------------ |
| 2    | Work pages, Max and Zeel project pages                       |
| 3    | Manufacturers page and Services pages                        |
| 4    | About, Contact, Booking                                      |
| 5    | Blog, legal and error pages                                  |
| 6    | Search text, redirects, `llms` files, share image            |
| 7    | Logo in emails, PDFs and previews, then launch checks        |
| 8    | Mobile app logo, as its own release from `main` after launch |
