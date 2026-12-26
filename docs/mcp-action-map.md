# MCP action map

Maps every tool in spec §7.4 (`docs/superpowers/specs/2026-12-05-admin-mcp-design.md`) to the existing code it will call. Tiers are from §7.3/§7.4.

Status per row: `OK` means a function exists and can be called as is. `PARTIAL` means the code exists but needs an extraction or a guard first; the plan forbids copying logic into the MCP layer. `MISSING` means nothing exists. Under the brief, `MISSING` rows are dropped from the catalogue unless Prashant asks for them. `NEW` means Prashant chose to keep the tool, so new code will be written for it.

All `actions.ts` paths below are `app/admin/actions.ts`, a `"use server"` module. "Role check" names what the function enforces itself:

- `assertCan(x)`: an in-action check through `src/lib/admin-permissions.ts`. It fails closed.
- `denyUnless(x)`: a route-only check in `app/api/admin/_lib/helpers.ts`.
- `roleAllowed`: superadmin and admin only, from `src/lib/lead-hunter/api.js`.
- `none`: the function has no check of its own.

## MISSING / PARTIAL summary

**NEW (1):**

- `lead_search_job_get`: a one-query getter in `src/lib/lead-hunter/api.js`, with a test. Built in Task 11.

**Dropped (4):** `invoice_payment_link`, `prospect_convert_to_lead`, `email_received_list`, `email_create_draft`. See "Dropped (owner decision 2026-12-05)" below.

**PARTIAL (11):**

- `dashboard_overview`
- `lead_add_note`
- `prospects_list`
- `lead_search_run`
- `bookings_list_upcoming`
- `linear_list_issues`
- `linear_create_issue`
- `linear_update_status`
- `bank_accounts_list`
- `proposal_update_draft` and `invoice_update_draft`: the functions exist but can change status. The tool input schema excludes `status`. See note 3.

## Dropped (owner decision 2026-12-05)

These tools are removed from the catalogue because no code exists for them:

- `invoice_payment_link`: no Razorpay payment-link code exists. `createRazorpayOrder` in `src/lib/razorpay.ts` creates a checkout order, not a link, and the public route `app/api/razorpay/create-order` is its only caller.
- `prospect_convert_to_lead`: nothing creates a `leads` row from a prospect.
- `email_received_list`: there is no inbound email table and no webhook.
- `email_create_draft`: the compose page sends directly, and nothing stores drafts.

Not counted: `audit_recent` (§7.6) is new by design. Role changes are excluded from v1 (§9).

## Cross-cutting notes (read before building)

1. **Data client identity.** `getSupabase()` in `actions.ts` runs as the Bearer user only inside `leadsMobileToken.run(token, …)` (`src/lib/admin-permissions.ts`). Only `app/api/admin/leads/route.ts` wraps its calls that way. The other mobile routes (clients, projects, proposals, invoices, reviews, bank-accounts, email, bookings) call actions without the wrapper. In those routes, `assertCan` passes through its `Authorization` header fallback, but `getSupabase()` falls back to the cookie client, which is anon in a Bearer request. The permission check and the data client disagree. **The MCP layer must wrap every `actions.ts` call in `leadsMobileToken.run(accessToken, …)`.** Some code ignores the wrapper because it calls `createClient()` directly and needs a client parameter before MCP can use it:
   - `getStats` in `app/api/admin/overview/route.ts`, with a copy in `app/admin/page.tsx`
   - `app/admin/search/actions.js`
   - `app/admin/funnel/actions.js`
   - the funnel page query

   `src/lib/lead-hunter/api.js` already takes a `supabase` argument.
2. **Superadmin gate.** No action checks for superadmin. Actions check the `view`, `write`, `send_email` and `manage_users` flags, and admin passes all of them except `manage_users`. Speaker passes `view`. The MCP auth gate must check `role === "superadmin"` itself, using `getPermissionsForAuth`. The superadmin email is hardcoded in `admin-permissions.ts`.
3. **Tier bypasses in existing functions:**
   - `updateProposal` and `updateInvoice` take `status` from input, default it to `"draft"`, and never check the current status. Called from a Change-tier tool, they could mark a record sent or paid, or reset a sent record to draft. The MCP tool must strip `status` and refuse unless the current status is `draft`.
   - `markInvoiceAsPaid` also emails the client (`sendPaymentConfirmation`) and creates a notification, yet it is gated by `write`, not `send_email`. The Confirm preview must say that an email will go out.
   - `updateLead`, `updateClient` and `updateProject` are full replaces through their zod schemas: omitted fields become null. An "update fields" tool must read the record first (`getLeadById` and so on), merge, then call the update.
   - `updateLead` and `updateLeadStatus` fire `after(() => runDecisionForLead(...))`. That is expected; listed so it is not a surprise.
   - The create actions (`addLead`, `addClient`, `createProject`, `createProposal`, `createInvoice`) return `{ success: true }` without the new id. The tool cannot tell Claude the new id unless the return value is extended.
4. **Bank numbers leak outside the bank tool.**
   - `getBankAccounts` returns `select("*")`.
   - `getInvoicesPaginated`, `getInvoiceById` and `sendInvoice` join `bank_account:bank_accounts(*)`.

   Masking exists only in the web UI (`app/admin/bank-accounts/PageContent.tsx:371-372`: `•••` plus the last 4 of `account_number`, and the last 4 of `iban`). **Owner decision:** mask all of `account_number`, `iban`, `routing_number`, `ifsc`, `swift_bic` and `upi_id` to their last 4 characters. Invoice reads in MCP must mask the joined `bank_account` the same way.

   These other functions in `actions.ts` also read full bank rows through the `bank_account:bank_accounts(*)` join:
   - `checkOverdueInvoices`
   - `markInvoiceAsPaid`
   - `sendPaymentConfirmationAction`
   - `globalSearch`, which matches invoices

   Any future tool that wraps one of them must mask its output in the same way.
5. **Lead search cache.** The app has no cache lookup. The Railway worker decides cache hits, and that code is not in this repo. `search_jobs.from_cache` is only known after the job runs. `searchCacheKey` exists in `src/lib/lead-hunter/search.js`, but nothing in the app reads a cache table. So the §7.4 preview "shows cache hit or budget cost" cannot be built today. **Owner decision:** every run is Confirm. The preview always shows the worst case, which is "1 search", plus the budget left for the month.
6. **Unsafe sort input.** `getReviewsPaginated` passes `col` straight into `.order(col)`. The MCP schema must restrict `col` to a fixed list. The other `get*Paginated` functions validate `col` through `paginationSchema` (`VALID_COLUMNS`).
7. **Outside the MCP scope, found while reading:**
   - `onboardUserComplete(userId)` is an exported server action. It has no auth check, uses the service role, and accepts any `userId`.
   - `checkOverdueInvoices()` is also exported with no auth check.
   - `app/api/cal-bookings/route.ts` lets any signed-in user through, with no role check.
   - `app/api/razorpay/create-order/route.ts` is public.

   Worth a separate look.

## Catalogue

### Dashboard

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `dashboard_overview` | read | `getStats()`, not exported, in `app/api/admin/overview/route.ts` (GET). Copy in `app/admin/page.tsx` | none | route: `denyUnless("view")`. `getStats` itself: none | **PARTIAL.** Extract `getStats` to `src/lib/` with a `supabase` parameter, and use it from both the route and the page. It calls `createClient()` (cookie), so it runs as anon under Bearer. |

### Leads

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `leads_list` (list/search) | read | `actions.ts` `getLeadsPaginated(params)` | `paginationSchema`: `{ page, pageSize≤100, search≤200, status, score, source, col, dir, sort }` | `assertCan("view")` | OK. Search covers name, email and company. `globalSearch(query)` also exists for cross-entity search. |
| `lead_get` | read | `actions.ts` `getLeadById(id)` | `id` | `assertCan("view")` | OK. `listLeadActivities(leadId)` (`assertCan("view")`) gives the history. |
| `lead_create` | change | `actions.ts` `addLead(formData)` | FormData, `leadSchema`: `name`, `email?`, `phone`, `company`, `services?`, `budget?`, `currency?`, `details?`, `notes?`, `follow_up_*?`, `timeline?`, `source?`, `status?` | `assertCan("write")` | OK. The mobile route converts JSON with `jsonToFormData`. Returns no new id. |
| `lead_update` (fields) | change | `actions.ts` `updateLead(formData)` | FormData: `id` plus the full `leadSchema` | `assertCan("write")` | OK, with merge: full replace, so read `getLeadById` first (note 3). `updateLeadFollowUp(formData)` (`id`, `follow_up_status` enum, `follow_up_at?`, `follow_up_time?`) is a narrow alternative. |
| `lead_change_stage` | change | `actions.ts` `updateLeadStatus(id, status)` | `id`, `status` ∈ `inquiry, discovery, proposal, in_progress, completed, lost` | `assertCan("write")` | OK. Fires `runDecisionForLead`. |
| `lead_add_note` | change | none dedicated. Closest: `actions.ts` `logLeadActivity(formData)` | FormData: `lead_id`, `outcome` ∈ `contacted, no_answer, interested, not_interested, other`, `note≤500?`, `next_follow_up_at?`, `expected_follow_up_at?`, `clear_follow_up?`, `next_follow_up_time?` | `assertCan("write")` | **PARTIAL.** No add-note action exists. Option A: `logLeadActivity` with `outcome="other"`. It appends a row through the `log_lead_activity` RPC. Option B: overwrite `leads.notes` through `updateLead`, which is destructive. Prashant to pick. A is safer. |
| `lead_delete` | confirm | `actions.ts` `deleteLead(id)` | `id` | `assertCan("write")` | OK. |

### Clients

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `clients_list` | read | `actions.ts` `getClientsPaginated(params)` | `paginationSchema` | `assertCan("view")` | OK. |
| `client_get` | read | `actions.ts` `getClientById(id)` | `id` | `assertCan("view")` | OK. `getClientHealth(id)` and `getClientChecklist(id)` are also available. |
| `client_create` | change | `actions.ts` `addClient(formData)` | FormData, `clientSchema`: `name`, `email?`, `phone`, `company` | `assertCan("write")` | OK. Rejects a duplicate email. Seeds the checklist. Status is forced to `onboarding`. Returns no id. |
| `client_update` | change | `actions.ts` `updateClient(formData)`, plus `updateClientStatus(id, status)` | `id` plus the full `clientSchema`. Status separately, ∈ `onboarding, active, at_risk, inactive, churned` | `assertCan("write")` both | OK, with merge (full replace). |
| `client_delete` | confirm | `actions.ts` `deleteClient(id)` | `id` | `assertCan("write")` | OK. Errors when 0 rows are deleted. |

### Projects

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `projects_list` | read | `actions.ts` `getProjectsPaginated(params)` | `paginationSchema` | `assertCan("view")` | OK. |
| `project_get` | read | `actions.ts` `getProjectById(id)` | `id` | `assertCan("view")` | OK. Joins the client's name, email and company. |
| `project_create` | change | `actions.ts` `createProject(formData)` | FormData, `projectSchema`: `client_id?`, `name`, `description?`, `status?`, `start_date?`, `deadline?`, `budget?`, `currency?` (default INR), `services?`, `notes?` | `assertCan("write")` | OK. Returns no id. |
| `project_update_status` | change | `actions.ts` `updateProjectStatus(id, newStatus)` | `id`, `status` ∈ `planning, in_progress, review, completed, on_hold, cancelled` | `assertCan("write")` | OK. `updateProject(formData)` exists too, as a full replace. |
| `project_delete` | confirm | `actions.ts` `deleteProject(id)` | `id` | `assertCan("write")` | OK. |

### Proposals

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `proposals_list` | read | `actions.ts` `getProposalsPaginated(params)` | `paginationSchema` | `assertCan("view")` | OK. Joins the lead's name, email, phone and company. |
| `proposal_get` | read | `actions.ts` `getProposalById(id)` | `id` | `assertCan("view")` | OK. `getProposalPricing(id)` is also available. |
| `proposal_create_draft` | change | `actions.ts` `createProposal(formData)` | FormData, `proposalSchema`: `lead_id?`, `title`, `content?` (sanitised), `pricing?` (sanitised), `currency?`, `timeline?`, `terms?` | `assertCan("write")` | OK. Status is forced to `draft`. Returns no id. `generateProposalDraft(leadId)` (AI draft, `assertCan("write")`) is optional. |
| `proposal_update_draft` | change | `actions.ts` `updateProposal(formData)` | FormData: `id` plus the full `proposalSchema`, including `status?` | `assertCan("write")` | **PARTIAL (guard).** The function accepts `status` and never checks the current one (note 3). **The MCP input schema excludes `status`**: status changes stay on their own tools. The tool also requires the current status to be `draft`. The update is a full replace, so the tool must merge with the current record first. |
| `proposal_send` | confirm | `actions.ts` `sendProposal(id)` | `id` | `assertCan("send_email")` | OK. Rate-limited. Emails the lead, sets `sent`, `sent_at` and a new `share_token`. |
| `proposal_delete` | confirm | `actions.ts` `deleteProposal(id)` | `id` | `assertCan("write")` | OK. |

### Invoices

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `invoices_list` | read | `actions.ts` `getInvoicesPaginated(params)` | `paginationSchema` | `assertCan("view")` | OK, but joins `bank_accounts(*)`. **Mask the joined `bank_account` to the last 4 characters** before returning it: `account_number`, `iban`, `routing_number`, `ifsc`, `swift_bic` and `upi_id` (owner decision, note 4). |
| `invoice_get` | read | `actions.ts` `getInvoiceById(id)` | `id` | `assertCan("view")` | OK, but joins `bank_accounts(*)`. **Mask the joined `bank_account` to the last 4 characters**: `account_number`, `iban`, `routing_number`, `ifsc`, `swift_bic` and `upi_id` (owner decision, note 4). |
| `invoice_create_draft` | change | `actions.ts` `createInvoice(formData)` | FormData, `invoiceSchema`: `client_id?`, `proposal_id?`, `bank_account_id?`, `items[]` (`description`, `quantity`, `rate`), `tax?`, `currency?`, `notes?`, `terms?`, `due_date?` | `assertCan("write")` | OK. Status is forced to `draft`. Computes totals and the exchange rate. Returns no id. |
| `invoice_update_draft` | change | `actions.ts` `updateInvoice(formData)` | FormData: `id` plus the full `invoiceSchema`, including `status?` | `assertCan("write")` | **PARTIAL (guard).** Same status bypass as proposals: the function could set `paid` without the Confirm step. **The MCP input schema excludes `status`**: status changes stay on their own tools. The tool also requires the current status to be `draft`. The update is a full replace, so the tool must merge first. |
| `invoice_send` | confirm | `actions.ts` `sendInvoice(id)` | `id` | `assertCan("send_email")` | OK. Rate-limited. The email includes bank details. |
| `invoice_mark_paid` | **confirm** | `actions.ts` `markInvoiceAsPaid(id, paidAt?)` | `id`, `paidAt?` (`YYYY-MM-DD…`) | `assertCan("write")` | OK, Confirm tier. **It emails the client** a payment confirmation (`sendPaymentConfirmation`). It also creates a notification, sets `share_token` and returns `whatsappUrl`. The preview must say that an email will go to the client. |
| `invoice_delete` | confirm | `actions.ts` `deleteInvoice(id)` | `id` | `assertCan("write")` | OK. |

### Reviews

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `reviews_list` | read | `actions.ts` `getReviewsPaginated({ page, pageSize, status, search, col, dir })` | the object shown | `assertCan("view")` | OK. **`col` is not validated** (note 6). Review text is untrusted (§7.5). |
| `review_set_status` (approve/reject) | change | `actions.ts` `updateReviewStatus(id, status)` | `id`, `status` ∈ `pending, approved, rejected` | `assertCan("write")` | OK. `toggleReviewVerified(id, is_verified)` also exists. |
| `review_delete` | confirm | `actions.ts` `deleteReview(id)` | `id` | `assertCan("write")` | OK. |

### Bookings (Cal.com)

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `bookings_list_upcoming` | read | inline `fetch("https://api.cal.com/v2/bookings")` in `app/api/admin/bookings/route.ts` (GET), with a copy in `app/api/cal-bookings/route.ts` (GET) | none | admin route: `denyUnless("view")`. `cal-bookings`: any signed-in user | **PARTIAL.** No shared function exists. Extract the fetch to `src/lib/` and use it from both routes. Neither filters to upcoming bookings; add a status or date filter. The admin route also runs `detectNewBookings` (a notifications side effect). Bookings text is untrusted. |

### Lead search

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `lead_search_usage` | read | `src/lib/lead-hunter/api.js` `getUsage(supabase)` | none (needs a client) | none in the function. Route: `leadSearchAccess` (`app/api/admin/lead-search/_lib/access.ts`) → `roleAllowed` | OK. Returns `{ status, body: budgetState }`, where `budgetState` is `{ used, limit: 230, percent, level: ok\|warning\|blocked }`. |
| `lead_search_jobs_list` | read | `api.js` `listJobs(supabase)` | none | as above | OK. Last 15 jobs, with columns `id, city, category, status, result_count, from_cache, error, created_at, finished_at`. |
| `lead_search_job_get` | read | none yet | `id` | to be checked by the caller: `roleAllowed` | **NEW: a one-query getter in `src/lib/lead-hunter/api.js`, with a test. Built in Task 11.** Only the 15-row `listJobs` exists today. |
| `prospects_list` | read | inline query in `app/admin/funnel/page.jsx` (`prospects`: `id, business_name, city, status, phone, email`, limit 500, `createClient()`) | none | page: `getCallerPermissions` + `canUseFunnel` | **PARTIAL.** Extract to `src/lib/lead-hunter/` with a client parameter. Scraped prospect data is untrusted. `getProspectActivities(id)` in `app/admin/funnel/actions.js` exists but uses `createClient()` (note 1). |
| `lead_search_run` | confirm | `api.js` `createJob(supabase, input, env)` | `{ city, category, maxResults? (1–50, default 20), forceRefresh? }` | none in the function; the caller does `roleAllowed`. RLS: policy "lh staff insert" | **PARTIAL.** Order of checks: kill switch `createEnabled(env)` (`LEAD_SEARCH_API_ENABLED === "true"`, otherwise 503), then input `planSearchRequest`, then budget `getUsage` → `budgetState` (fails closed with 503; blocked returns 429), then the insert of a pending `search_jobs` row. The Railway worker re-checks the budget and decides cache hits. **Preview (owner decision):** it always shows the worst case, which is "1 search", plus the budget left for the month from `getUsage`. The app cannot know about a cache hit in advance (note 5). Do not use `app/admin/search/actions.js` `requestLeadSearch`: it duplicates this logic on the cookie client and **skips the kill switch**. |

### Email

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `email_sent_list` | read | `actions.ts` `getSentEmails(page, pageSize, search?)` | positional `page`, `pageSize`, `search?` | `assertCan("view")` | OK. Swallows errors and returns an empty list. |
| `email_send` | confirm | `actions.ts` `sendCustomEmailAction(data)` | `{ from?, subject, body, to: JSON string of addresses, files?: JSON string, lead_id?, client_id? }` | `assertCan("send_email")` | OK. Rate-limited (5 per minute; 2 per recipient). Logs to `sent_emails`. Attachments come from the `email-attachments` storage. `getRecipients()` (`assertCan("view")`) helps pick addresses. |
| `whatsapp_send` | confirm | `sendWhatsappMessage` in `src/lib/whatsapp/send.ts` (same path as the admin WhatsApp page) | `{ to, kind: "text"\|"template"\|"document", text?, consent?, document?: { type, id, payment? } }` | caller RLS (`whatsapp_messages` write policy) | Recipient must be a lead or client phone. `text` and `document` (one admin PDF, caption in `text`) only inside the 24h window. The PDF is rendered as the caller, stored in the private `whatsapp-docs` bucket and sent as a 10-minute signed link. `template` needs `consent: true` and is charged by Meta. Both rules are checked at preview and again at send. Logs to `whatsapp_messages`. |

### Linear

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `linear_list_issues` | read | `listIssues({ status, assignee, search, limit, after })`, not exported, in `app/api/admin/linear-issues/route.ts` (GET, query params) | as shown | route: `denyUnless("view")` | **PARTIAL.** Extract `linearQuery`, `listIssues`, `updateIssue` and `getIssueStates` to `src/lib/`. |
| `linear_create_issue` | change | `createLinearIssue({ title, description, labelIds })`, not exported, duplicated in `app/api/admin/report-issue/route.ts` and `app/api/admin/report-error/route.ts` (POST) | `title`, `description` | route: `denyUnless("report")` | **PARTIAL.** It hardcodes the `[Mobile]` prefix and mobile labels in the route body. Extract a neutral `createLinearIssue` with `findOrCreateLabel`. |
| `linear_update_status` | change | `updateIssue({ issueId, title?, stateId?, assigneeId?, priority?, comment? })`, not exported, in `linear-issues/route.ts` (PATCH) | as shown | route: `denyUnless("write")` | **PARTIAL.** Extract it as above. `getIssueStates` returns only `type: "unstarted"` states, so moving an issue to done or in progress needs that query widened. |

### Team / roles

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `team_list` | read | `actions.ts` `getUsersWithRoles()` | none | `assertCan("manage_users")` | OK. Uses the **service-role** client (`auth.admin.listUsers`). Returns id, email, name, role, flags and onboarding status. Role changes (`updateUserRole`, `addUserInvite`, `deleteUser`, `resendInvitation`) are excluded from v1 under §9. |

### Bank accounts

| Tool | Tier | Existing function | Input shape | Role check | Status / notes |
|---|---|---|---|---|---|
| `bank_accounts_list` (masked) | read | `actions.ts` `getBankAccounts()` | none | `assertCan("view")` | **PARTIAL.** It returns `select("*")` unmasked. No server-side masking exists; the UI masks at `app/admin/bank-accounts/PageContent.tsx:371-372`. The MCP tool must mask `account_number`, `iban`, `routing_number`, `ifsc`, `swift_bic` and `upi_id` to their last 4 characters (owner decision). **The same masking applies to invoice reads** (`invoices_list`, `invoice_get`). Where else numbers are read: the `bank_accounts(*)` join in invoice list, get and send, `checkOverdueInvoices`, `markInvoiceAsPaid`, `sendPaymentConfirmationAction` and `globalSearch` (note 4), and the invoice RPC (`supabase/migrations/20260712000003_update_invoice_rpc_with_bank.sql`, used by the preview/PDF). No writes in v1. |
