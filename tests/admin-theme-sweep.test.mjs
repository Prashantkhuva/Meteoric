import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Files already migrated to the light admin theme. Each redesign task appends its files.
const MIGRATED = [
  "app/admin/admin-shell.tsx",
  "app/admin/layout.tsx",
  "app/admin/loading.tsx",
  "app/admin/error.tsx",
  "app/admin/components/Sidebar.tsx",
  "app/admin/components/TopBar.tsx",
  "app/admin/components/GlobalSearchPalette.tsx",
  "app/admin/components/ShortcutsModal.tsx",
  "app/admin/components/Toast.tsx",
  "app/admin/components/StatusBadge.tsx",
  "app/admin/components/StatusSelect.tsx",
  "app/admin/components/KPICard.tsx",
  "app/admin/components/IconButton.tsx",
  "app/admin/components/Checkbox.tsx",
  "app/admin/components/FormField.tsx",
  "app/admin/components/ConfirmDialog.tsx",
  "app/admin/components/Pagination.tsx",
  "app/admin/components/Toolbar.tsx",
  "app/admin/components/BulkActionBar.tsx",
  "app/admin/components/LeadFormModal.tsx",
  "app/admin/components/RichEditor.tsx",
  "app/admin/leads/page.tsx",
  "app/admin/leads/PageContent.tsx",
  "app/admin/follow-ups/page.tsx",
  "app/admin/follow-ups/PageContent.tsx",
  "app/admin/funnel/page.jsx",
  "app/admin/funnel/PageContent.jsx",
  "app/admin/search/page.jsx",
  "app/admin/search/PageContent.jsx",
  "app/admin/decisions/page.tsx",
  "app/admin/decisions/PageContent.tsx",
  "app/admin/cal-bookings/page.tsx",
  "app/admin/cal-bookings/PageContent.tsx",
  "app/admin/components/LeadOutcome.tsx",
  "app/admin/page.tsx",
  "app/admin/components/DashboardClient.tsx",
  "app/admin/components/LeadsTrendChart.tsx",
  "app/admin/components/RevenueTrendChart.tsx",
  "app/admin/proposals/page.tsx",
  "app/admin/proposals/PageContent.tsx",
  "app/admin/invoices/page.tsx",
  "app/admin/invoices/PageContent.tsx",
  "app/admin/bank-accounts/page.tsx",
  "app/admin/bank-accounts/PageContent.tsx",
  "app/admin/projects/ContractPanel.tsx",
  "app/admin/projects/page.tsx",
  "app/admin/projects/PageContent.tsx",
  "app/admin/clients/page.tsx",
  "app/admin/clients/PageContent.tsx",
  "app/admin/reviews/page.tsx",
  "app/admin/reviews/PageContent.tsx",
  "app/admin/compose/page.tsx",
  "app/admin/compose/PageContent.tsx",
  "app/admin/sent-emails/page.tsx",
  "app/admin/sent-emails/PageContent.tsx",
  "app/admin/users/page.tsx",
  "app/admin/users/PageContent.tsx",
  "app/admin/settings/page.tsx",
  "app/admin/settings/PageContent.tsx",
];

const LEGACY =
  /#EAEFFF|#0a0a0a|#121212|#0c0c0c|#070707|#151515|text-white|bg-white\/|border-white|ring-white|divide-white|text-black|(?:text|bg|border)-(?:emerald|red|sky|amber|blue|yellow|orange)-\d{3}/i;

const TOKENS = [
  "background",
  "card",
  "card-raised",
  "overlay",
  "border",
  "border-soft",
  "border-faint",
  "text",
  "text-muted",
  "text-faint",
  "accent",
  "accent-soft",
  "tint",
  "navy-deep",
  "on-accent",
  "emerald",
  "amber",
  "red",
  "sky",
  "violet",
  "star-gold",
  "input-fill",
  "pressed-fill",
  "overlay-scrim",
  "shimmer-base",
  "shimmer-highlight",
  "success-tint",
  "error-tint",
  "info-tint",
  "amber-tint",
  "sky-tint",
  "violet-tint",
  "r-sm",
  "r-md",
  "r-lg",
  "r-xl",
  "r-sheet",
  "shadow-card",
  "shadow-float",
];

for (const file of MIGRATED) {
  test(`no legacy dark classes in ${file}`, () => {
    const src = readFileSync(file, "utf8");
    const hits = src
      .split("\n")
      .flatMap((line, i) =>
        LEGACY.test(line) ? [`${i + 1}: ${line.trim()}`] : [],
      );
    assert.deepEqual(hits, []);
  });
}

test("index.css defines scoped --a-* admin tokens", () => {
  const css = readFileSync("src/index.css", "utf8");
  assert.match(css, /\[data-admin\]/);
  for (const t of TOKENS)
    assert.ok(css.includes(`--a-${t}:`), `missing --a-${t}`);
  assert.match(css, /@theme inline/);
});

test("layout scopes tokens with data-admin and loads admin fonts", () => {
  const src = readFileSync("app/admin/layout.tsx", "utf8");
  assert.match(src, /data-admin/);
  assert.match(src, /Satoshi/);
  assert.match(src, /ClashDisplay/);
});
