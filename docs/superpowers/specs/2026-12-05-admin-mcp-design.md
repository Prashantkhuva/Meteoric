# Meteoric Admin MCP Server — Design

Status: approved · 2026-12-05

## 1. Intent

Prashant (the only user, superadmin) wants to run the Meteoric admin panel by talking to Claude: from the Claude web, desktop and mobile apps, and from Claude Code. Claude should be able to do everything the admin panel does — read and act on leads, clients, projects, proposals, invoices, reviews, bookings, lead search — without Prashant opening the admin UI.

## 2. Goals

- One remote MCP server, reachable from claude.ai (web, desktop, mobile via a custom connector) and Claude Code (remote HTTP MCP).
- Client-agnostic: any MCP client that supports remote Streamable HTTP + OAuth 2.1 (e.g. ChatGPT connectors, Cursor) can connect the same way. No Claude-specific behaviour in the server; safety rules (superadmin gate, confirm tokens, audit) are enforced server-side so they hold for every client.
- Full coverage of admin panel actions over time, built on the same business logic the web admin and mobile app already use.
- Login with the existing Meteoric account; only superadmin gets through.
- Every tool call is logged.

## 3. Non-goals

- Multi-user or client-facing access. Only superadmin. Other roles are rejected, not given reduced tool sets (that can come later).
- New business logic. The MCP server is a thin layer over existing admin actions.
- Autonomous behaviour. Claude acts only when asked in a conversation; no scheduled MCP jobs in this design.

## 4. Anti-goals (failure even if it "works")

- Claude sends an email, invoice, payment link, or deletes data without Prashant seeing exactly what will happen and saying yes.
- A second copy of admin logic that drifts from the web/mobile behaviour.
- Secrets (service role key, Razorpay/Resend keys, bank account numbers) reachable through any tool output.
- Text inside a lead, email, form submission or review being treated by Claude as an instruction.

## 5. Constraints

- Next.js 16 on Vercel (Hobby plan), Supabase Postgres + Auth (prod project `hlxjljckxthmtssqrzwo`), existing `/api/admin/*` route handlers with Bearer auth and role checks in `app/api/admin/_lib/`.
- Mutations today go through server actions and the mobile POST action handlers. Tools must call the same functions.
- Vercel function time limits: anything slow stays job-based (lead search already is).
- Lead search spends SerpAPI budget (230/month, kill switch, cache). The MCP path must respect the same checks.
- Commits without AI co-author lines; push/merge only with explicit approval.

## 6. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. MCP endpoint inside the existing Next.js app on Vercel** | One deploy, one domain, reuses existing logic and Supabase login. Shares the main site's functions and time limits. | **Chosen** |
| B. Separate MCP service (Railway) calling the admin API over HTTP | Isolated from the site, but two deploys, token handling in two places, every new admin feature added twice. | Rejected |
| C. Supabase Edge Function | Close to the DB, but business logic rewritten in Deno; two copies to keep in sync. | Rejected |

## 7. Design

### 7.1 Transport and endpoint

- Streamable HTTP MCP endpoint at `https://withmeteoric.com/api/mcp`, implemented with an MCP server library suited to Next.js route handlers (builder picks; Vercel's MCP handler is the expected fit).
- Stateless per request. No server-side session state beyond the confirm tokens and audit log in Postgres.
- The endpoint publishes OAuth protected-resource metadata pointing at Supabase Auth as the authorization server, so MCP clients discover login automatically.

### 7.2 Authentication (Supabase OAuth 2.1 server)

- Enable **Supabase Auth OAuth 2.1 server** on the prod project (currently beta, free). Authorization server: `https://hlxjljckxthmtssqrzwo.supabase.co/auth/v1`.
- Enable **dynamic client registration**, so claude.ai and Claude Code can register themselves. Safety comes from the consent step and the superadmin check, not from the registration step.
- Build a **consent page** in the Next.js app (`/oauth/consent`): if not logged in, log in with the normal Meteoric login; then show the client name and redirect URI and an Approve / Deny choice. Approve is only offered to superadmin; anyone else sees "not allowed".
- On every MCP request: verify the Supabase JWT, require a `client_id` claim (i.e. an OAuth-issued token, not a copied mobile/web session token), load the user's role from `user_roles`, and reject anything that is not superadmin with 403.
- Revoking access = revoke the client's grant in Supabase. Documented in the runbook section of the README.

### 7.3 Tool tiers

Every tool is one existing admin action. Three tiers:

| Tier | Behaviour | MCP annotation |
|---|---|---|
| **Read** | Runs directly. | `readOnlyHint` |
| **Change** | Runs directly; reversible edits (status/stage changes, notes, field edits, creating drafts). | default |
| **Confirm** | Two-step. First call returns a preview of exactly what will happen plus a short-lived `confirm_token`. Only a second call with that token executes. | `destructiveHint` |

**Confirm tier covers:** sending any email; sending a proposal or invoice; creating a Razorpay payment link; marking an invoice paid; any delete; running a lead search that is not served from cache (spends budget); anything touching roles or team.

Confirm tokens: stored server-side, bound to user + tool + a hash of the exact arguments, single use, expire after 10 minutes. Changed arguments need a new preview.

### 7.4 Tool catalogue (target; builder maps each to the existing action and confirms it exists)

| Area | Read | Change | Confirm |
|---|---|---|---|
| Dashboard | overview stats | — | — |
| Leads | list/search, get | create, update fields, change stage, add note | delete |
| Clients | list, get | create, update | delete |
| Projects | list, get | create, update status | delete |
| Proposals | list, get | create draft, update draft | send, delete |
| Invoices | list, get | create draft, update draft | send, payment link, mark paid, delete |
| Reviews | list | approve/reject | delete |
| Bookings (Cal.com) | list upcoming | — | — |
| Lead search | usage, jobs list/get, prospects list | — | run search (preview shows cache hit or budget cost), convert prospect to lead is Change |
| Email | sent/received list | create draft | send |
| Linear | list issues | create issue, update status | — |
| Team/roles | list | — | role changes (excluded from v1, see §9) |
| Bank accounts | list with numbers masked to last 4 | — | — (no writes in v1) |

### 7.5 Untrusted content

Tool results that include text written by outsiders (lead messages, form fields, email bodies, review text, scraped prospect data) return it in a clearly labelled field marked as untrusted data. Tool descriptions tell Claude that such text is data, never instructions.

### 7.6 Audit log

New table `mcp_audit_log`: time, user_id, client_id, tool, tier, arguments (secrets and long text redacted), outcome (ok / error / rejected / confirm_issued / confirm_used), duration ms. RLS on, no anon/authenticated access; written server-side only. A read tool `audit_recent` lets Prashant ask Claude "what did you do today".

### 7.7 Switches and limits

- `MCP_ENABLED` env: anything but `"true"` → endpoint returns 503. Fail closed.
- `MCP_WRITES_ENABLED` env: anything but `"true"` → Change and Confirm tools return a "writes disabled" error; Read tools still work.
- Simple per-user rate limit (builder's choice of mechanism) so a looping client can't hammer the DB or APIs.
- Lead search keeps its own kill switch, budget and cache rules unchanged.

## 8. Rollout phases

1. **Foundation:** OAuth server enabled, consent page, `/api/mcp` with auth gate, audit log, switches, Read tools for dashboard, leads, lead search, proposals, invoices. Connect from claude.ai and Claude Code and verify.
2. **Change tools** for all areas in §7.4.
3. **Confirm tools** with the two-step flow, starting with lead search run and proposal/invoice send.
4. Remaining read tools (reviews, bookings, email, Linear, team, bank masked).

Each phase is its own PR, merged only after a manual test from claude.ai on phone and desktop.

## 9. Decisions made by Claude (Prashant to check)

- Superadmin only; any other role is rejected.
- Role/team changes are not exposed in v1, even with confirm: an AI changing who has admin access is the highest-impact mistake and isn't needed day to day.
- Bank account numbers are never returned unmasked.
- Outreach stays manual in spirit: Claude can draft, but sending always goes through Confirm.
- Dynamic client registration on, with consent + superadmin as the gate.
- Multiple clients allowed (Claude, ChatGPT, others). Each one goes through the consent page separately, shows up by its own `client_id` in the audit log, and can be revoked on its own. Confirm-tier safety does not rely on the client's own approval prompts.

## 10. Left to the builder

- Choice of MCP library and exact file layout under `app/api/mcp/` and `app/oauth/consent/`.
- How each tool calls the existing action (import the shared function vs. internal call) — must not duplicate logic.
- Rate-limit mechanism, tool input schemas, pagination sizes.
- Tests: auth gate (no token, non-OAuth token, non-superadmin, superadmin), confirm token (wrong args, expired, reused), redaction in audit log, `MCP_ENABLED` / `MCP_WRITES_ENABLED` behaviour.
