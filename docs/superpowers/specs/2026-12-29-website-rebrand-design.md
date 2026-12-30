# Meteoric website rebrand: design

Date: 2026-12-29. Status: approved by the owner 2026-12-29. Branch: `rebrand`.

Items marked **(my call)** were not decided by the owner. Change any of them.

## Intent

Meteoric's current clients are small businesses, MSMEs and factories. The current site talks to SaaS founders and startups: it never mentions manufacturing. The rebrand makes the site speak to business owners, shows real client work, and gives them an easy way to get in touch.

## Goals

- A factory or shop owner understands what Meteoric does within a few seconds, in plain words.
- Real client projects are the main proof: Max Kitchenware, Zeel Metal and Hotel Lee Platinum on the homepage, plus Let'em Know, the first client, on the Work page.
- **Book a call** (the Cal.com pop-up) is the main action on every page, as on the current site. **Send an enquiry** (the requirement form) is second. WhatsApp is only a small extra link. Decided by the owner 2026-12-30.
- One brand everywhere: website, admin, emails, PDFs and mobile app.
- Existing Google pages keep working. Every removed page redirects.

## Non-goals

- Admin layout and features. Only its logo changes; it was redesigned in December 2026.
- Database, payments (Razorpay stays off), and email or WhatsApp automation.
- Rewriting the 33 blog posts. They get the new look only.
- A dark mode. The public site is light only **(my call)**.

## Must not happen

- Made-up numbers, reviews, timelines or results.
- Personal or sample projects shown as client work.
- Space or astronaut images. Huemor, an agency with a similar audience, already uses that theme.
- An unfinished rebrand reaching `main`.

## Approaches

| Approach                                       | Good                                                     | Bad                                                          |
| ---------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| **1. Replace pages in place on `rebrand`** ✔   | One codebase; URLs, forms, blog and admin stay connected | The branch must be kept up to date with `main`               |
| 2. Build beside the old site, switch at launch | Old and new can be compared in the same app              | Two sets of components, then a large clean-up                |
| 3. Start a new project                         | Clean start                                              | Forms, blog, SEO data and admin must all be moved or rebuilt |

Approach 1 is used. The owner asked for all work to stay on a separate branch until the rebrand is complete.

## Brand

### Logo

The owner chose Crest: a dome over a curved band. The finished files are in `.tmp/logo/final/` (git-ignored) and move into `public/brand/` in the first build step.

- Use the outlined SVG logo. Use `meteoric-mark-small.svg` below 24px.
- The browser tab icon needs a version that is visible on dark tabs. The plain black icon is not.
- The curve is the brand's one repeated shape. It appears in the homepage top, the page ending and the page change.

### Colour

| Token      | Value     | Use                               |
| ---------- | --------- | --------------------------------- |
| `ink`      | `#111111` | Text, main buttons, dark sections |
| `ink-soft` | `#4a4a4a` | Supporting text                   |
| `on-dark`  | `#2b2b2b` | Shapes and second buttons on dark |
| `line`     | `#d9d9d9` | Light dividers **(my call)**      |
| `mist`     | `#ececec` | Cards, second buttons             |
| `fog`      | `#f3f3f2` | Homepage top background           |
| `paper`    | `#ffffff` | Page background                   |

Colour comes only from client work, photos and video. Each project panel uses that client's colour: Max `#0f2747`, Zeel `#dd7a3c`, Hotel `#f1e8da`.

### Type

- Bricolage Grotesque from Google Fonts through `next/font`, weights 300 to 500. It replaces Inter and Switzer on public pages. If the owner stops liking it, Clash Display is the fallback, so the font is set in one place.
- Headings: weight 300, letter spacing -0.04em, line height 1, sentence case. Changed from weight 500 on 2026-12-30, after the owner asked for the premium type of the reference websites. Small headings and buttons keep 400 and 500.
- Five sizes only, as variables in `src/index.css`: `--t-1` (46 to 124px) page titles, `--t-2` (38 to 88px) section titles, `--t-3` (30 to 56px) large rows, `--t-4` (22 to 26px) small headings, `--t-lead` lead text.
- Body: 18px on desktop, 17px on phones, line height 1.5. No text below 15px.

### Shape and space

- Radius: 28px for panels and cards, 14px for screenshots, full for buttons.
- Page width 1360px. Side space 32px on desktop, 18px on phones.
- Space above each section: `--gap-section`, 120px to 224px. Space below a section title: `--gap-head`, 44px to 96px.
- Thin vertical lines divide the page into quarters. One flow line runs from the page top to the footer, crosses over between sections and follows the scroll. It replaced the small crosses on 2026-12-30 at the owner's request. Pages with long texts have neither.

### Drawings and pictures

- Line drawings are the second visual next to client screens: website windows (Work), a screen, a phone, machine parts and the logo as a construction drawing (`src/data/line-art.ts`). They draw themselves when a page opens.
- No stock photos.

## Motion

| Where          | What happens                                                                                                                                                                                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage top   | Client screens travel along a wide curve, 520s per turn. Scrolling spins them past; on computers the top holds still while one screen grows to the page width                                                                                                              |
| Every page     | Headings rise line by line, rows and cards rise in turn, once, as they come into view                                                                                                                                                                                      |
| Project pages  | The phone slides up in front of the website                                                                                                                                                                                                                                |
| Footer         | The curve flattens while scrolling                                                                                                                                                                                                                                         |
| Work panels    | Panels stick and stack; each shrinks slightly as the next slides over it. Not on screens too short to show a whole panel                                                                                                                                                   |
| Big statement  | Words turn from grey to ink while scrolling                                                                                                                                                                                                                                |
| Buyer journey  | One phone goes from a search to the real Zeel Metal product page to a ready WhatsApp message, then the owner's phone gets the enquiry. The search and chat are labelled as examples. It replaced the steel rack on 2026-12-30: the owner found the rack hard to understand |
| Step chart     | Services and manufacturer pages: a line links Talk, Build, Review and Launch. Review asks "Happy with it?": no goes back to Build, yes goes on to a live client website                                                                                                    |
| How we work    | About: three panels that show their point. The account manager drops out, technical words turn into plain ones, a website grows. On phones the panels stack                                                                                                                |
| Page titles    | The line drawing beside the title draws itself                                                                                                                                                                                                                             |
| Four steps     | The scene holds still while one client website is built with the scroll: brief, empty page, design, a change, live                                                                                                                                                         |
| Reviews        | All approved reviews in one sliding row, in the colours of the client website; the cards close up as the row arrives                                                                                                                                                       |
| Questions      | Answers open and close with a smooth height change                                                                                                                                                                                                                         |
| Page change    | A curved black sheet covers the page, the logo mark builds up on it, then it lifts. About 1.4s                                                                                                                                                                             |
| First visit    | The logo builds up on black, letter by letter, then the curved sheet lifts. Under 2.6s, once per visit                                                                                                                                                                     |
| Menu and links | Small hover changes                                                                                                                                                                                                                                                        |

- The owner asked for the logo opening on 2026-12-30; it replaces the earlier plan to have no loading screen. It is plain CSS, so the page opens even if scripts fail.
- The homepage top moves for more than 5 seconds, which WCAG 2.2.2 says needs a pause button. The owner had the button removed on 2026-12-30. The screens still stop when off screen and for people who ask for less motion.
- With reduced motion on, everything is still and all content is visible.
- Use CSS first and the installed GSAP where CSS is not enough. No new animation package. The 3D homepage scene is removed; the 3D packages are uninstalled only if nothing else uses them.

## Pages

### Menu

- Header: Work, Services, About, Blog, then **Send an enquiry** as a text button and **Book a call** as the black button. Phones get a full-screen menu with both, and Book a call stays visible in the header. The links sit in a centred grey track with a highlight that rests on the current page and slides to the link in use. The bar turns black over black sections (`data-dark`). The phone menu is black with very large links. On page load the track opens from its middle, the links rise one by one, then the buttons arrive.
- Footer: Manufacturers, all service pages, Company and Legal links. SaaS and startup pages stay linked here.

### Homepage

The approved draft is `.tmp/home3/index.html` (version 3, accepted by the owner on 2026-12-30; small fixes follow during the build). Order:

1. **Top.** "A website as solid as your business.", Book a call, Send an enquiry, and the moving client screens on white. The screens always start below the buttons with a clear gap, on every screen height.
2. **Built for real businesses.** Stacked panels in the client's colour for Max Kitchenware, Zeel Metal and Hotel Lee Platinum. Each shows one whole computer screen that nothing covers, and a link to the live website.
3. **How a buyer finds you.** One phone, four steps: they search, they find your product, they message you, you get the enquiry.
4. **You talk to the person who builds it.** A very large statement that turns from grey to ink on scroll, then Talk, Build, Review, Launch. The client reviews a working preview, not a separate design.
5. **What clients say.** Real reviews, approved in the admin panel. The SS Creation review is not genuine and must never appear. The newest three, in full and word for word, as still cards. Hidden when there are none. "Worked with us? Leave a review" opens the existing form.
6. **Good questions.** Cost, what we need, adding products, other businesses.
7. **Ending.** "Tell us what you make.", Book a call, Send an enquiry, footer.

The owner rejected photo tiles of products, workshops and rooms as cheap. Client websites are the only pictures on the homepage. The "Who we build for" section is removed; the top text already names manufacturers and hotels.

### Other pages

| Page                                                                                                                              | Plan                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/websites-for-manufacturers` (new)                                                                                               | What a factory website needs, Max and Zeel as proof, questions, Book a call. First niche page; later niches reuse its layout                                                                                                                                                                                                        |
| `/work`                                                                                                                           | Four client projects first, including Let'em Know. Then a small "Our own projects" list for Habit Flow, MegaBlog and Mobile Preview Simulator, clearly labelled                                                                                                                                                                     |
| `/work/[slug]`                                                                                                                    | The need, what we built, screens, live link. Add Max Kitchenware and Zeel Metal. No results unless the client confirms them                                                                                                                                                                                                         |
| `/case-studies`                                                                                                                   | Removed. 308 redirect to `/work` **(my call)**                                                                                                                                                                                                                                                                                      |
| `/services`                                                                                                                       | One screen that rebuilds itself while scrolling: website, product catalogue, landing page, web app. Same blocks, with our own line drawings of machine parts. No client product photos as decoration (owner, 2026-12-30)                                                                                                            |
| `/services/[slug]`, `/saas-mvp-development`, `/startup-landing-page-design`, `/web-app-development`, `/nextjs-development-agency` | URLs and search text stay. New look                                                                                                                                                                                                                                                                                                 |
| `/about`, `/author/prashant-khuva`                                                                                                | New look, founder photo, plain story                                                                                                                                                                                                                                                                                                |
| `/contact`, `/booking`                                                                                                            | Calendar and form first, with WhatsApp as a small link. Existing form logic, spam check and booking stay                                                                                                                                                                                                                            |
| `/blog`, `/blog/[slug]`                                                                                                           | One line drawing per article that shows its subject (`src/data/blog-summary.ts`), one large black article first, sticky topic buttons, compact rows on phones. Article text and URLs unchanged. Share images: the logo on its construction lines for all pages, and title plus drawing for each article (`scripts/generate-og.mjs`) |
| Privacy, terms, editorial policy, 404, maintenance                                                                                | New look only                                                                                                                                                                                                                                                                                                                       |

Max links to `max-kitchenware.vercel.app` and `max-kitchenware-shop.vercel.app`, labelled "Under development", until its own domain is ready.

### Contact actions

- **Book a call** opens the existing Cal.com pop-up and is tracked as `booking_click`. **Send an enquiry** opens the existing form and is tracked as `enquiry_click`. Without JavaScript they go to `/booking` and `/contact`.
- WhatsApp appears only as a small text link in the footer and on the Contact page.

- That link opens `wa.me` with a short ready-made message naming the page the visitor came from.
- The number is 94260 42923 (`wa.me/919426042923`), kept in one place, `src/data/organization.ts`.
- Clicks are tracked as `whatsapp_click` with the button location, like the existing `booking_click` event.

## Logo in the rest of the product

Change the logo in the admin sidebar, login and OAuth pages, email banner, PDF generator, invoice and proposal previews, favicons, web manifest, share images and search data. PDF and email layouts stay as they are.

The mobile app's login and lock screens and its app icon change last. A new app icon needs a full app release, so it ships through the normal release flow after the website launch, not from this branch.

## Search

- Page titles, descriptions and structured data move from "startups" to small businesses and manufacturers on the homepage, About and Services. SaaS pages keep their own wording.
- Every removed or renamed URL is logged in `docs/url-changes.md`. Redirects are added in one final pass: 308, straight to the final page, with a test in `tests/next-config-redirects.test.mjs`.
- Update the sitemap, `public/llms.txt`, `public/llms-full.txt` and the IndexNow list in the same pass.

## Quality bar

- Works from 360px to 2560px wide and on short laptop screens (1366×650), with no sideways scroll or overlap.
- WCAG 2.2 AA: contrast, keyboard use, visible focus, 44px touch targets on main actions.
- Core Web Vitals targets on phones: LCP under 2.5s, CLS under 0.1, INP under 200ms. Screenshots go through `next/image`, and each one downloads once even though the ring repeats it.
- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass before each step is called finished.

## Branch and launch

- All rebrand work is committed to `rebrand`. Nothing merges to `main` until the whole rebrand is finished and the owner approves it.
- Urgent fixes and mobile releases still go through `main`. `main` is merged into `rebrand` before each build step.
- Before the first push, check what the Vercel preview connects to. A preview that uses the live database or email could create real leads, so test forms only after that is known.
- Launch is one pull request, followed by checks of the live pages, redirects, booking pop-up, enquiry form and WhatsApp link.

## Build order

1. Brand base: tokens, font, logo files, buttons, header, footer, page change.
2. Homepage.
3. Work pages, including Max and Zeel.
4. Manufacturers page and Services.
5. About, Contact, Booking.
6. Blog, legal and error pages.
7. Logo in admin, emails and PDFs.
8. Search text, redirects, full checks, launch.
9. Mobile app logo, as its own release.

The owner reviews the result after each step.

## Promises on the site

Confirmed by the owner on 2026-12-29. Use this wording and promise nothing beyond it.

- **Price:** "You get the full price in writing before we start. Extra work is priced separately."
- **Review:** "You see a working preview and ask for changes before it goes live."
- **Text:** "If the text is not ready, we write it for you." This is included in the price.

## Still open

- Before step 3: the owner removes the test product "aaaa" from the Max Kitchenware website.
- Logo: the owner chose to go ahead with Crest for now. It is close to corbelAI's logo and no trademark check has been done.
