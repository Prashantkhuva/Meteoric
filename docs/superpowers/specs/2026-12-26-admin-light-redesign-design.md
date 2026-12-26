# Web admin light redesign — design

Date: 2026-12-26. Status: awaiting approval.

## Intent

Web admin (`app/admin`, dark, `#070707`/`#EAEFFF`) looks nothing like the mobile app (light, navy, Satoshi/Clash). Owner wants one product feel across web and mobile, and one source of truth so they stay in step.

## Goals

- Whole web admin in the mobile light theme: same palette, fonts, radii, shadows, badge/button/card shapes.
- Web tokens use the same names and values as `AppPalette.light` (`mobile/lib/core/theme.dart`, mirrored in `mobile/design/admin-redesign.html`). Change a value in one, edit the same-named value in the other.
- Shared component kit so pages stop hand-rolling hex classes.
- Flow tidy-up: sidebar grouped by workflow, consistent page header / filters / list → detail pattern, desktop layout of the mobile screens.
- No behavior change: server actions, status transitions, pagination (15/page), email/WhatsApp flows untouched.

## Non-goals

- Dark mode toggle (mobile is locked light; web follows).
- `/preview/*` invoice/proposal PDF routes (keep dark print theme).
- Marketing site, mobile app code, DB, API routes.
- New features.

## Anti-goals

- A light skin over dark-era spacing/shapes (that is approach A; rejected).
- Regressions in invoice, proposal, lead, contract flows.
- Leaking admin tokens into the marketing site (it already defines `--accent`, `--border-color` etc. at `:root`).

## Constraints (found in code)

- Tailwind v4, tokens in `src/index.css` `@theme`. Marketing tokens occupy `:root` with overlapping names, so admin tokens are scoped under a wrapper attribute (`data-admin`, set in `AdminShell`) and prefixed.
- Admin colors are hardcoded Tailwind arbitrary values (`#EAEFFF` ×417, `#0a0a0a`/`#121212` ×140, `text-white/NN`, `border-white/[0.06]`). All must go.
- Fonts: web has Inter + Switzer (`next/font`). Mobile has Satoshi + Clash Display in `mobile/assets/fonts`. Copy to `public/fonts`, load via `next/font/local` scoped to admin only (do not add weight to marketing pages).
- ~15.8k lines: Sidebar 405, 24 shared components, 16 page files (several 1,000–1,700 lines).
- `lint` only; no Prettier in repo, but user rule: run formatter after edits (use Prettier with existing style, check files touched).

## Approaches

- **A. Recolor in place** — tokens + hex swap. Fast, low risk; shapes/spacing stay dark-era. Rejected: does not fix "vibe".
- **B. Tokens + shared component kit, migrate pages onto it** — consistent, one place to change, moderate size. **Chosen** (owner: "whichever is best").
- **C. Full per-page redesign from mobile screens** — closest match, highest regression risk. Rejected.

## Design (B)

**Tokens.** In `src/index.css`: `[data-admin] { --a-background:#f4f5f7; --a-card:#fff; … }` using exactly the `AppPalette.light` field names (camelCase → kebab: `--a-card-raised`, `--a-text-muted`, `--a-accent-soft`, …), plus `--a-r-sm/md/lg/xl/sheet` and `--a-shadow-card/float`. Exposed to Tailwind with `@theme inline` so classes read `bg-a-card text-a-text border-a-border rounded-a-lg shadow-a-card`. A short `docs/admin-tokens.md` lists the web↔Dart name map.

**Fonts.** Satoshi (body) + Clash Display (headings/numbers) as `--font-a-body`, `--font-a-display`; applied on the admin wrapper only.

**Kit** (`app/admin/components/ui/` or extend existing): `Card`, `Button` (primary navy / secondary / ghost / danger), `Badge` (success/error/info/amber/sky/violet tints — replaces `StatusBadge` internals), `Input/Select/Textarea` (inputFill), `Table`, `Modal/Sheet`, `ConfirmDialog`, `Toast`, `Pagination`, `Toolbar` (search + filter chips), `PageHeader`, `KPICard`, `EmptyState`, `Skeleton` (shimmer tokens). Existing shared components are restyled in place, not renamed, so pages keep their imports.

**Shell.** Light sidebar, grouped by workflow:
- Pipeline: Leads, Follow-ups, Funnel, Bookings, Lead search
- Money: Proposals, Invoices, Bank accounts
- Delivery: Projects, Clients, Reviews
- Comms: Compose, Sent emails
- Admin: Users, Settings, Decisions

Top bar with title, global search (⌘K palette, restyled), shortcuts kept. Remove dark grain overlay.

**Flow pattern for every list page:** PageHeader (title + primary action) → Toolbar (search, filter chips, bulk bar) → Card/Table → Pagination; detail opens in a right-side Sheet (desktop) like mobile bottom sheet. Existing modals keep their logic, get Modal/Sheet chrome.

## Phases (each = one branch/PR, verified in browser)

1. Tokens, fonts, `data-admin` wrapper, shell (Sidebar, TopBar, search palette, Toast, loading/error).
2. Kit components + restyle shared components; docs/admin-tokens.md.
3. Pages by group: Pipeline → Money → Delivery → Comms → Admin.
4. Dashboard (+ charts: Leads/Revenue trend recolor to token palette).
5. Sweep: grep for leftover `#EAEFFF|#0a0a0a|#121212|text-white|border-white`, lint, build, formatter check, a11y contrast pass (text ≥ 4.5:1), responsive pass (mobile web).

## Verification

`npm run lint`, `npm run build`, formatter check on touched files, Playwright/Chrome screenshots of each page at 1440 and 390 widths against `mobile/design/admin-redesign.html`, grep sweep above returns zero in `app/admin`.

## Left to the builder

Exact kit file layout; per-page filter chip sets; chart palette mapping; which modals become Sheets vs stay Modals (default: forms → Modal, record detail → Sheet).

## Builder's calls (mine, not the owner's)

- Prefix `--a-` + `data-admin` scope to avoid marketing token collision.
- Right-side Sheet for detail on desktop.
- Sidebar grouping names above.
- One PR per phase.
