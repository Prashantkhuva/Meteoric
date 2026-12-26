# Admin Light Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the whole web admin into the mobile app's light theme, with shared tokens, a shared component kit and a workflow-grouped shell.

**Architecture:** `--a-*` CSS variables scoped under `[data-admin]` in `src/index.css`, named after `AppPalette.light` fields, exposed to Tailwind via `@theme inline` (`bg-a-card`, `text-a-text`, …). Existing shared components are restyled in place (same names/props); a few kit components are added. Pages migrate by replacing hardcoded dark classes with token classes. A node test (`tests/admin-theme-sweep.test.mjs`) greps migrated files for legacy dark classes; its file list grows each task, so progress is enforced.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4, `next/font/local`, `node --test`, Playwright (installed) for screenshots.

**Spec:** `docs/superpowers/specs/2026-12-26-admin-light-redesign-design.md`

## Global Constraints

- Token values = `AppPalette.light` in `mobile/lib/core/theme.dart` (copy from `mobile/design/admin-redesign.html` `:root`): background `#f4f5f7`, card `#ffffff`, cardRaised `#fafafb`, overlay `#eef0f3`, border `rgba(16,24,40,.08)`, borderSoft `.05`, borderFaint `.03`, text `#101423`, textMuted `#5d6372`, textFaint `#9ba1ad`, accent `#37477c`, accentSoft `rgba(55,71,124,.08)`, tint `#eef1f8`, navyDeep `#232e52`, onAccent `#fff`, emerald `#0f9f6e`, amber `#c27803`, red `#d63b3b`, sky `#2f6fdb`, violet `#6e56cf`, starGold `#b7791f`, inputFill `#f1f2f5`, pressedFill `rgba(16,24,40,.04)`, overlayScrim `rgba(10,14,28,.42)`, shimmerBase `#eceef1`, shimmerHighlight `#f7f8fa`, successTint `rgba(15,159,110,.1)`, errorTint `rgba(214,59,59,.1)`, infoTint `rgba(55,71,124,.1)`, amberTint `rgba(194,120,3,.11)`, skyTint `rgba(47,111,219,.1)`, violetTint `rgba(110,86,207,.1)`. Radii sm 8 / md 12 / lg 16 / xl 20 / sheet 24 px. Shadows: card `0 1px 2px rgba(16,24,40,.05), 0 8px 24px rgba(16,24,40,.05)`; float `0 8px 24px rgba(16,24,40,.1), 0 2px 6px rgba(16,24,40,.06)`.
- Fonts: Satoshi (body, weights 400/500→Medium, 700, 900) and Clash Display (400/500/600/700), from `mobile/assets/fonts`, admin only.
- Tokens prefixed `--a-`, scoped to `[data-admin]`; never touch marketing `:root` tokens.
- No behavior change: server actions, status transitions, pagination 15/page, email/WhatsApp flows untouched. Do not touch `app/preview/**`.
- Existing component names/props stay (pages import them). Status badge keys in `StatusBadge` unchanged.
- After every edit run Prettier on touched files (`npx prettier --write <files>` then `--check`), then `npm run lint`. Temp files go under `.tmp/` in the project.
- Commits: no Claude/AI attribution lines.
- One branch + PR per phase (`feat/admin-light-phase-N`), branched from `main`.

## Review Focus

- Long unbroken text (client names, emails, 80-char subjects) overflows table cells/cards → must truncate or wrap, no horizontal page scroll.
- Status keys not in the badge map (legacy `new/contacted/qualified/won`, unknown string) → fall back to neutral badge, never crash.
- Empty lists / zero data in dashboard charts → EmptyState / flat chart, no NaN.
- Text contrast on tinted badges and `textFaint` on white below 4.5:1 → use `text-a-text-muted` for any text that carries meaning.
- 390px-wide viewport: sidebar drawer, tables, sheets usable; modals not taller than viewport (scroll inside).

---

## Phase 1 — Tokens, fonts, shell

### Task 1: Sweep guard test + token layer + fonts

**Files:**
- Create: `tests/admin-theme-sweep.test.mjs`, `docs/admin-tokens.md`, `public/fonts/Satoshi-*.woff2` / `ClashDisplay-*.woff2` (convert the ttf from `mobile/assets/fonts` if no woff2 tool; otherwise ship ttf)
- Modify: `src/index.css`, `app/admin/layout.tsx`, `app/admin/admin-shell.tsx`

**Interfaces:**
- Produces: Tailwind utilities `bg-a-background|card|card-raised|overlay|input-fill|accent|accent-soft|tint|navy-deep|success-tint|error-tint|info-tint|amber-tint|sky-tint|violet-tint`, `text-a-text|text-muted|text-faint|accent|on-accent|emerald|amber|red|sky|violet|star-gold`, `border-a-border|border-soft|border-faint`, `rounded-a-sm|md|lg|xl|sheet`, `shadow-a-card|a-float`, `font-a-body`, `font-a-display`.
- Produces: `tests/admin-theme-sweep.test.mjs` exports nothing; it reads a `MIGRATED` string array at top. Each later task appends its files.

- [ ] **Step 1: Write failing test.** `admin-theme-sweep.test.mjs` with `MIGRATED = ["app/admin/admin-shell.tsx","app/admin/layout.tsx","app/admin/loading.tsx","app/admin/error.tsx"]`; for each file assert source has no match for `/#EAEFFF|#0a0a0a|#121212|#0c0c0c|#070707|#151515|text-white|bg-white\/|border-white|text-black/i`. Add a second test: `src/index.css` contains `[data-admin]` and each token name listed above as `--a-<kebab>`.
- [ ] **Step 2:** Run `npm test -- --test-name-pattern=admin` (or `node --test tests/admin-theme-sweep.test.mjs`). Expected: FAIL.
- [ ] **Step 3:** Add `[data-admin]{…}` block and `@theme inline { --color-a-*: var(--a-*); … }` to `src/index.css`. Add `next/font/local` Satoshi + Clash Display in `app/admin/layout.tsx` (CSS vars `--font-satoshi`, `--font-clash`), apply as `font-a-body` on wrapper. `AdminShell` root div gets `data-admin` and `bg-a-background text-a-text`; remove the dark grain overlay and dark loading spinner colors. Restyle `loading.tsx` / `error.tsx`.
- [ ] **Step 4:** Write `docs/admin-tokens.md`: table web `--a-*` ↔ Dart `AppPalette` field.
- [ ] **Step 5:** Run test (PASS), `npm run lint`, `npm run build`. Open `/admin` in browser: light canvas, Satoshi loaded (DevTools Computed font).
- [ ] **Step 6:** Prettier + commit `feat(admin): light theme tokens and fonts`.

### Task 2: Shell — Sidebar, TopBar, search palette, shortcuts modal

**Files:**
- Modify: `app/admin/components/Sidebar.tsx`, `TopBar.tsx`, `GlobalSearchPalette.tsx`, `ShortcutsModal.tsx`, `app/admin/admin-shell.tsx` (page titles map keeps all current routes + `/admin/follow-ups`, `/admin/funnel`, `/admin/search`, `/admin/decisions`, `/admin/reviews`)
- Modify: `tests/admin-theme-sweep.test.mjs` (append these 4 + `Toast.tsx`)
- Modify: `app/admin/components/Toast.tsx`

**Interfaces:**
- Consumes: Task 1 token utilities.
- Produces: sidebar `sections` constant regrouped: (no label) Dashboard; **Pipeline** Leads, Follow-ups, Lead Hunter funnel, Run lead search, Decisions, Bookings; **Money** Proposals, Invoices, Bank Accounts; **Delivery** Projects, Clients, Reviews; **Comms** Compose, Sent Emails; pinned bottom: Users (if present today), Settings. Hrefs and icons unchanged.

- [ ] **Step 1:** Append files to sweep test; run → FAIL.
- [ ] **Step 2:** Restyle: sidebar white card surface (`bg-a-card border-r border-a-border`), active item `bg-a-accent-soft text-a-accent` with Clash Display section labels in `text-a-text-faint`; keep collapse state key `meteo_sections` (index order changes → bump key to `meteo_sections_v2` so stale collapsed state does not hide wrong groups). Mobile drawer scrim `bg-a-overlay-scrim`. Toast tints from `success/error/info-tint`.
- [ ] **Step 3:** Run test (PASS), lint, build. Browser at 1440 and 390: nav works, ⌘K opens palette, `?` opens shortcuts, active route highlighted for every item.
- [ ] **Step 4:** Prettier + commit; open PR phase 1.

---

## Phase 2 — Component kit

### Task 3: Restyle shared components in place

**Files:**
- Modify: `app/admin/components/{StatusBadge,StatusSelect,KPICard,IconButton,Checkbox,FormField,ConfirmDialog,Pagination,Toolbar,BulkActionBar,LeadFormModal,RichEditor}.tsx`
- Modify: sweep test (append all)

**Interfaces:**
- Consumes: Task 1 utilities.
- Produces: unchanged exports/props. `StatusBadge` colors map → token tints: draft/planning/cancelled/inactive = neutral (`bg-a-overlay text-a-text-muted`); inquiry/onboarding/in_progress/active/completed = accent (`bg-a-info-tint text-a-accent`); discovery/sent = sky; proposal/at_risk/partial/pending/on_hold = amber; viewed/review = amber; accepted/paid/approved = emerald; lost/rejected/overdue/churned = red. Unknown key → neutral.

- [ ] **Step 1:** Add test in a new `tests/admin-status-badge.test.mjs`: import the color-resolution logic is not exported, so assert by source scan that every key from the old map still appears in the new `StatusBadge.tsx` (list the 26 keys) and that the fallback line references the neutral entry (not `colors.inquiry`). Run → FAIL.
- [ ] **Step 2:** Restyle each component. Inputs: `bg-a-input-fill rounded-a-md border-a-border focus:ring-a-accent/30`. Buttons inside components: primary `bg-a-accent text-a-on-accent`. Cards `bg-a-card border-a-border rounded-a-lg shadow-a-card`.
- [ ] **Step 3:** Tests PASS, lint, build; visually check a page that uses each (leads page covers most) at 1440/390.
- [ ] **Step 4:** Prettier + commit.

### Task 4: New kit components

**Files:**
- Create: `app/admin/components/{Card,Button,PageHeader,EmptyState,Skeleton,Sheet,Modal,DataTable}.tsx`
- Create: `tests/admin-kit.test.mjs`
- Modify: sweep test

**Interfaces (Produces):**
- `Button({variant:"primary"|"secondary"|"ghost"|"danger", size?:"sm"|"md", icon?, loading?, ...button props})`
- `Card({className?, padded?:boolean, children})`
- `PageHeader({title:string, subtitle?:string, actions?:ReactNode})` — Clash Display title
- `EmptyState({icon, title:string, hint?:string, action?:ReactNode})`
- `Skeleton({className?})` — shimmerBase→shimmerHighlight animation
- `Modal({open, onClose, title, children, footer?})` — centered, `max-h-[90dvh]` inner scroll, `rounded-a-sheet`, Esc closes, focus trap via existing `useFocusTrap` hook
- `Sheet({open, onClose, title, children, footer?})` — right-side 520px (full width < 640px), same a11y
- `DataTable<T>({columns:{key,header,render,className?}[], rows:T[], rowKey:(r:T)=>string|number, onRowClick?, empty?:ReactNode})` — cells `truncate`, wrapper `overflow-x-auto`

- [ ] **Step 1:** Write failing tests in `admin-kit.test.mjs` (source-scan): each file exports its named component; `Modal.tsx` and `Sheet.tsx` reference `useFocusTrap` and handle `"Escape"`; `DataTable.tsx` contains `truncate` and `overflow-x-auto`; `StatusBadge`-style unknown fallback n/a. Run → FAIL.
- [ ] **Step 2:** Implement components per Interfaces; no new dependencies.
- [ ] **Step 3:** Tests PASS; add a throwaway `/admin/__kit` page under `.tmp` is not allowed in repo — instead verify via leads page in Task 5. Lint/build.
- [ ] **Step 4:** Prettier + commit; open PR phase 2.

---

## Phase 3 — Pages (one task per group; each = branch/PR)

Common steps for Tasks 5–9 (apply per page file listed):
- [ ] **S1:** Append the group's files to the sweep test → FAIL.
- [ ] **S2:** Replace page chrome with `PageHeader` → `Toolbar` → `Card`/`DataTable` → `Pagination`; replace hand-rolled buttons/inputs/badges/dialogs with kit; record-detail panels become `Sheet`, create/edit forms `Modal`; empty lists use `EmptyState`; loading uses `Skeleton`. Do not change data fetching, server-action calls, state logic, or status transitions.
- [ ] **S3:** Sweep test PASS, lint, build.
- [ ] **S4:** Browser check each page at 1440 and 390: list, filter, open detail, create/edit, one primary action (send/mark-paid where applicable on a staging/test record only — no real emails; Resend test mode delivers only to `ADMIN_EMAIL`), long-text row, empty state. Screenshot into `.tmp/shots/` and compare with `mobile/design/admin-redesign.html`.
- [ ] **S5:** Prettier + commit per page; PR for the group.

### Task 5: Pipeline
Files: `app/admin/leads/PageContent.tsx` (1658 lines — split out `LeadDetailSheet.tsx` and `LeadTable.tsx` beside it while migrating), `follow-ups/PageContent.tsx`, `funnel/PageContent.jsx`, `search/PageContent.jsx`, `decisions/PageContent.tsx`, `cal-bookings/PageContent.tsx`, `components/LeadOutcome.tsx`.
Do leads first: it proves the kit; fix kit gaps in Task 3/4 files, not by page-local hacks.

### Task 6: Money
Files: `proposals/PageContent.tsx`, `invoices/PageContent.tsx` (1705 lines — split detail/sheet and form into sibling files), `bank-accounts/PageContent.tsx`. Extra check: line-item editor totals unchanged vs. before (compare a draft invoice total pre/post).

### Task 7: Delivery
Files: `projects/PageContent.tsx`, `projects/ContractPanel.tsx`, `clients/PageContent.tsx`, `reviews/PageContent.tsx`. Extra check: contract panel states (draft/sent/signed/void) render.

### Task 8: Comms
Files: `compose/PageContent.tsx`, `sent-emails/PageContent.tsx`, `components/RichEditor.tsx` (editor content area stays white, toolbar tokenized).

### Task 9: Admin
Files: `users/PageContent.tsx`, `settings/PageContent.tsx`. Extra check: onboarding flow `?onboarding=1` renders in light theme.

---

## Phase 4 — Dashboard

### Task 10: Dashboard + charts

**Files:** Modify `app/admin/page.tsx`, `components/DashboardClient.tsx`, `LeadsTrendChart.tsx`, `RevenueTrendChart.tsx`, `KPICard.tsx`; sweep test.

- [ ] **Step 1:** Append to sweep test → FAIL.
- [ ] **Step 2:** Page uses `PageHeader`, KPI row of `KPICard`, charts in `Card`. Chart strokes/fills use `var(--a-accent)`, `var(--a-emerald)`, grid `var(--a-border-soft)`, text `var(--a-text-faint)`; zero-data series renders flat line with `EmptyState` hint, no NaN.
- [ ] **Step 3:** Run `node --test tests/dashboard-stats-parity.test.mjs` (must still pass — data untouched) plus sweep; lint; build; browser check with empty and populated data.
- [ ] **Step 4:** Prettier + commit; PR.

---

## Phase 5 — Sweep

### Task 11: Final sweep and QA

**Files:** `tests/admin-theme-sweep.test.mjs`, any leftovers.

- [ ] **Step 1:** Replace `MIGRATED` list with a recursive scan of all `app/admin/**/*.{tsx,jsx,ts}` (excluding none). Run → lists leftovers (expect FAIL if any).
- [ ] **Step 2:** Fix every leftover (token class or kit component).
- [ ] **Step 3:** Run `npm test`, `npm run lint`, `npm run build`, `npx prettier --check` on all touched files.
- [ ] **Step 4:** Contrast pass: for `text-a-text-faint` usages, confirm none carry required info (grep + eyeball); badge text on tints ≥ 4.5:1 (check `a-accent`, `a-emerald`, `a-amber`, `a-red`, `a-sky`, `a-violet` on their tints with a contrast calculator; darken the token text color only if below, and mirror the change in `theme.dart` + `docs/admin-tokens.md`).
- [ ] **Step 5:** Full browser walkthrough of every sidebar item at 1440 and 390; confirm `/preview/invoice/<id>` and `/preview/proposal/<id>` still render dark and print.
- [ ] **Step 6:** Commit, PR, note in PR body the web↔Dart token mapping doc.

## Self-review notes

- Spec coverage: tokens/fonts/scope (T1), shell + regrouped sidebar (T2), kit (T3–4), flow pattern + Sheet/Modal (T5–9), dashboard (T10), sweep/contrast/responsive/preview-untouched (T11), docs mapping (T1, T11). Dark toggle and PDF routes intentionally absent.
- Sidebar regroup differs from today's CRM/Sales/Work/Email (spec call): Clients/Reviews move to Delivery, Bookings to Pipeline.
- Tests are source-scan guards plus existing suites; visual fidelity is verified by browser screenshots, since the repo has no component-test harness.
