# Lead Hunter Phase 1: Database Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Meteoric Supabase tables that hold cold prospects, their activity, search jobs, campaigns and a permanent Do-Not-Contact list, with staff-only access and a least-privilege role for the Phase 2 Python worker.

**Architecture:** One set of new SQL files, developed in `supabase/proposed/lead-hunter/` (the repo's "not applied by accident" folder) and proven in the in-process PGlite harness (`tests/rls`) before any real database sees them. Phone, email and domain matching is implemented once in SQL (ported from Lead Hunter's `processing/normalize.py` and `suppression.py`) and pinned to Python behaviour by shared golden vectors. One guard trigger on `prospects` owns key computation, Do-Not-Contact blocking and duplicate detection. Existing tables are never altered.

**Tech Stack:** PostgreSQL / Supabase (RLS, plpgsql, security definer functions), Node `node:test` + `@electric-sql/pglite` for local checks.

**Spec:** "Lead Hunter AI: Automated Lead Hunting Plan" (Phase 0 plan cites https://claude.ai/artifact/UWjbqKHSUL9rgrsu1fjjBq, sections "Safety" and "Phases"); owner's Phase 1 brief and review of 2026-11-29. The artifact was not readable from this session; the brief and the review fixes below are the working spec.

## Revision 2 (owner review, 2026-11-29)

What changed from revision 1: (1) staff cannot set `do_not_contact` by hand unless the keys are already on the list, and `lh_mark_do_not_contact` is the only way to add keys; (2) explicit `revoke` on every new function and table, with role-checked `lh_is_do_not_contact`; (3) worker inserts are `new` only, via column grants; (4) duplicate and DNC checks also run when phone, email or website is updated; (5) Phase 2/3 columns fixed, none for sending or scheduling; (6) `campaign_id` on `search_jobs` and `prospects`, worker may create search jobs; (7) activity author is always the signed-in user, `system`/`legacy_contacted` are not staff kinds, and a test proves the worker cannot use old public functions; (8) CSV has 6 phones and 2 emails; (9) test database is PGlite only, `meteoric-staging` is not a test target, Punebestdentist gets no domain key.

## Revision 3 (owner approval with three fixes, 2026-11-29)

(1) The duplicate check also matches rows already marked `duplicate`, and `duplicate_of` always points at the original prospect; (2) `service_role` has no access to any of the five new tables, and the permanence and frozen-contact tests also run as the database owner so the triggers are really tested; (3) `duplicate_of` is cleared whenever a row leaves `duplicate`. Execution: branch `phase-1-database`, local commits per task without AI attribution, files staged by name, the owner's `.gitignore` change never staged. If `worker_cannot_use_old_public_functions` fails, stop and show the failing functions; `05_` is not written without the owner's approval.

## Revision 4 (05\_ approved by the owner, 2026-11-29)

Task 4's measurement found exactly two old public functions executable by the worker: `get_invoice_with_client(bigint,text)` and `get_proposal_with_lead(bigint,text)` (public share-link RPCs, `PUBLIC` execute, security definer, token-guarded). The owner chose to harden them: `05_harden_public_function_execute.sql` revokes `PUBLIC` execute on those two functions only and grants `anon`, `authenticated`, `service_role` explicitly; `05_rollback_harden_public_function_execute.sql` gives `PUBLIC` back. `ALLOWED_OLD_FUNCTIONS` stays empty. Tests in `public_function_hardening.test.mjs` cover the share-link behaviour itself (the existing `npm test` does not). Order of use: `lead-hunter-test` first; production only after a separate owner "haan", and an invoice share link and a proposal share link are opened immediately after applying.

## Revision 5 (external review, 2026-11-29)

Supersedes the matching text in Tasks 1, 3 and 6 where they differ. (1) `rollback.sql` revokes the worker's grants explicitly instead of `DROP OWNED BY` (a non-superuser owner gets "permission denied to drop objects" on PostgreSQL 16+); tested on real PostgreSQL 17 with `embedded-postgres` and a non-superuser owner. (2) A website key comes only from a real domain, seven more shared hosts, no key from "N/A", "-", "none". (3) A duplicate never becomes `new` by itself; a `new` row matching a contacted, replied, won, lost or previously_contacted row is a duplicate whichever came first (new `lh_prospects_flag_matches` trigger). (4) The phone field holds one number (`lh_assert_one_phone`). (5) Leading and trailing non-breaking and zero-width characters are removed from email and website (`lh_trim`). Where SQL now differs from Python, the runbook lists it for Phase 2; Python was not changed.

## Revision 6 (second external review, 2026-11-29)

Supersedes the matching text in Task 3. (1) The duplicate search skips rows whose original is the row being checked, so a row is never its own original. (2) `duplicate_of` always points at the real original: when an original becomes a duplicate, the rows that pointed at it move to its original (`lh_prospects_follow_original`, an `after update` trigger without a column list, because the guard can change the status inside an update that names only email or phone). (3) `do_not_contact` rows count like worked rows for matching, in both directions (guard and `lh_prospects_flag_matches`); nothing is copied onto the list. (4) `random_ops.test.mjs` runs fixed-seed random operations (insert, status, details, refuse) and checks after every step that no `new` row matches a worked or `do_not_contact` row, no row is its own original, and `duplicate_of` is set only on duplicates and never points at a duplicate. (5) The runbook has a "For Phase 3: before Send" section.

## Findings that shape this plan (read-only checks, 2026-11-29)

| Check                                            | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lead Hunter `main` vs `origin/main`              | Both `197cecfbbd771080c1dc23467040b6893a0d53ce`. Identical. (Local refs; no fetch was run.)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/old-contacted-leads.csv`                   | Header + **6 data rows**: **6 phones, 2 emails** (Kumar Pacific mall and Teeth have an email; the other four are WhatsApp only). Businesses: Flavours Street Cafe, Kumar Pacific mall, Punebestdentist.com Dental Clinic Kharadi, Rajasthali Indian Souvenirs, Silkyworld Antiques Store, Teeth. No website column.                                                                                                                                                                                                                                                                                                                   |
| Lead Hunter git status                           | `?? docs/` only: the CSV and `docs/superpowers/` are **untracked**. Nothing else uncommitted. Do not delete or move them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Meteoric git status                              | `main` == `origin/main`; ` M .gitignore` is the owner's uncommitted work. Do not touch it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Vercel link                                      | No `vercel.json`, no `.vercel/`, no Vercel deployments or statuses on the GitHub repo. No evidence of a Vercel link. Vercel's side cannot be seen from here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Railway link                                     | `railway-app[bot]` deployments exist (`perpetual-passion / production`); newest `760a1c2` (2026-09-07), `inactive` since 2026-09-28, no newer one. **The owner checks the Railway dashboard themselves**; this plan does not depend on the answer.                                                                                                                                                                                                                                                                                                                                                                                    |
| Lead Hunter CI                                   | `.github/workflows/ci.yml` runs tests only (Python 3.11-3.13). It does not deploy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Local Supabase                                   | `npx supabase` 2.107.0 resolves but **Docker is not installed**, so `supabase start` cannot run. Not usable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Test database                                    | **PGlite only** (owner decision). `meteoric-staging` is being removed and must **not** be used as a test database. Before Phase 2 the owner will create a new empty Supabase project `lead-hunter-test`, only after a separate "haan".                                                                                                                                                                                                                                                                                                                                                                                                |
| Local emulation                                  | `tests/rls/` runs the repo migrations in PGlite with Supabase stubs. This is the Phase 1 test bed. It proves SQL logic, not live settings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Roles today                                      | `user_roles.role` in (`superadmin`,`admin`,`speaker`). Applied policies use an inline `exists (select 1 from user_roles ...)` check, as in `20261123000002_lead_activities_v2.sql`. The `is_staff()` helpers exist only in `supabase/proposed/`, so this plan does **not** depend on them.                                                                                                                                                                                                                                                                                                                                            |
| Admin app API                                    | Server actions in `app/admin/actions.ts` plus routes under `app/api/admin/*`. Permissions come from `getCallerPermissions()` in `src/lib/admin-permissions.ts`; `user_roles` is the only role source; the service-role client (`src/lib/supabase/service.ts`) bypasses RLS. Phase 1 adds **no** app code.                                                                                                                                                                                                                                                                                                                             |
| Lead Hunter matching rules (must stay identical) | Phone: strip non-digits; 12 digits starting `91` → drop `91`; 11 digits starting `0` → drop `0`; keep last 10; fewer than 10 digits → empty. Email: `strip().lower()`. Domain: `business_domain(url)` = root host (no `www`, path or query), but **empty** when the host equals or ends with a shared host (social sites, directories, `google.com`, `g.page`, `goo.gl`, `maps.app.goo.gl`, `linktr.ee`, `bit.ly`). A key is skipped when blank. Any one key matching blocks. A prospect that only _matched_ a refused business is blocked but its own contacts are **not** copied onto the list (a shared agency email would chain). |
| Domain source                                    | Lead Hunter's domain key comes from the **website** field only, never from an email's domain, so `gmail.com` is never a key.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Old public functions                             | Postgres grants `execute` on new functions to `PUBLIC` by default, and every role (including the worker) is in `PUBLIC`. Old functions such as the share-token RPCs, `list_users_with_roles`, `set_user_role`, `decision_accuracy` may therefore be callable by the worker unless an earlier migration revoked it. `supabase/proposed/20261122000001_staff_only_rls.sql` revokes some of these from `anon`/`public`, which implies they are open today. Task 4 measures this; it is not assumed.                                                                                                                                      |

## Global Constraints

- Phase 1 is database only: no Next.js code, no Python worker code, no Admin UI.
- New tables only: `prospects`, `prospect_activities`, `search_jobs`, `campaigns`, `do_not_contact`. Never `alter`, `drop` or add policies/grants to any existing **table**. A test compares a catalog snapshot of every pre-existing table before and after. Old **function** privileges are touched only by the owner-approved `05_` file in Task 4, and only on `get_invoice_with_client(bigint,text)` and `get_proposal_with_lead(bigint,text)`.
- Cold prospects live only in the new tables. Nothing is written to `leads`, `clients`, `lead_activities`.
- All `id` columns are `bigint generated always as identity`. Foreign keys are resolved by subquery in seeds, never hard-coded ids. No array columns for text values.
- No staff login means no data: `anon` and no-role users get zero rows and zero writes. Only `superadmin` and `admin` read or write. `speaker` gets nothing.
- Do-Not-Contact is permanent on phone, email and website domain. No `update`, `delete` or `truncate` path exists for any role, including `service_role`. `service_role` has **no access at all** to the five new tables (it bypasses RLS but not grants, so every privilege is revoked). Phase 1 data is reached only by signed-in staff, the worker role, or the database owner.
- **Explicit privileges everywhere:** every new table, function and trigger function gets `revoke ... from public, anon` (and from `authenticated`, `service_role` and the worker wherever they are not meant to have it) before any `grant`. Never rely on Supabase default privileges.
- No auto-send of any kind: no queue table, no schedule or send column, no send-related grant to the worker. Contact is recorded only by a signed-in staff member. The only draft field is plain text (`draft_en`).
- The worker role gets the minimum grants listed in Task 4 and is **not** `service_role` and does **not** bypass RLS.
- **Technical rules (both must be followed):**
  1. A `BEFORE` trigger cannot see generated columns (stored generated columns are computed after `BEFORE` triggers). So `phone_key`, `email_key`, `domain_key` are **ordinary columns filled by the `BEFORE` guard trigger**, computed from `NEW.phone`, `NEW.email`, `NEW.website`. No role has a column grant on the key columns.
  2. The worker has **no** privilege on `do_not_contact`, but the guard triggers must read it. All trigger functions and `lh_is_do_not_contact` are `security definer`, owned by the migration owner, with `set search_path = public`. Do **not** use `force row level security` on any new table, so the owner reads past RLS. A test proves a worker insert still gets blocked by the list.
  3. RLS `with check` runs on the row **after** `BEFORE` triggers. A worker-inserted row that the trigger turns into `duplicate` or `do_not_contact` must therefore pass the worker's policy: the policy allows `status in ('new','duplicate','do_not_contact')`, and the column grant (no `status`, no `duplicate_of`) is what stops the worker from choosing them.
- Files stay in `supabase/proposed/lead-hunter/` until the owner approves a real apply. Nothing in this plan is run against real Supabase.
- Real Supabase (any project) gets no SQL, migration or `supabase db push` without a separate, explicit "haan" from the owner after Task 7.
- Never read or print any `.env*` file, key or connection string. Never print business contact data beyond the 6 seed rows.
- No commit, push or deploy unless the owner asks. When asked: no `Co-Authored-By` or Claude/AI attribution (owner's global rule). Never touch the owner's uncommitted changes.
- Format every touched file with the project's formatter before finishing (Prettier for `.md`/`.mjs`/`.json`); re-run `npx prettier --check` on them.

## Review Focus

| #   | Input or failure                                                                                                         | Expected behaviour                                                                                                                | Pinned by                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Phone written `+91 98765 43210`, `098765-43210`, `91 9876543210`, or a landline like `2067256888`                        | Same 10-digit key as Python; fewer than 10 digits gives no key                                                                    | Task 1 golden vectors; Task 3 `dnc_matches_phone_variants`                                                                 |
| 2   | Two unrelated businesses both list `facebook.com/...`, `justdial.com/...` or `sites.google.com`                          | Shared host gives no domain key; neither is blocked nor marked duplicate                                                          | Task 1; Task 3 `shared_host_does_not_block_other_business`                                                                 |
| 3   | Staff sets `status='do_not_contact'` by hand (insert or update), or a prospect only _matches_ a refused business         | By hand without list keys: rejected. Match: auto-blocked and its own keys **not** copied. Only `lh_mark_do_not_contact` adds keys | Task 3 `staff_cannot_set_dnc_directly`, `matched_prospect_contacts_not_copied`                                             |
| 4   | A prospect's phone, email or website is edited to a refused or already-known value                                       | Same DNC block and duplicate check as on insert; a refused prospect's contact fields are frozen                                   | Task 3 `update_to_refused_phone_is_blocked`, `update_to_known_phone_becomes_duplicate`, `refused_prospect_contacts_frozen` |
| 5   | Worker (or any role) calls old public functions, writes status/`duplicate_of`/`contacted`, or lists/changes list entries | Worker reads or changes nothing outside the five tables and its own column grants; list entries cannot be changed by anyone       | Task 3 `dnc_is_immutable_for_every_role`; Task 4 `worker_cannot_use_old_public_functions`, `worker_cannot_fake_contact`    |

---

## File Structure

All new, all under `supabase/proposed/lead-hunter/` unless noted:

| File                                             | Responsibility                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `01_normalization.sql`                           | `lh_normalize_phone`, `lh_normalize_email`, `lh_business_domain`; immutable, no grants (called only from definer triggers)                 |
| `02_core_tables.sql`                             | `campaigns`, `search_jobs`, `prospects`, `prospect_activities`, indexes, RLS, staff grants, `updated_at` trigger                           |
| `03_do_not_contact.sql`                          | `do_not_contact`, immutability triggers, `prospects` guard trigger, propagation trigger, `lh_mark_do_not_contact`, `lh_is_do_not_contact`  |
| `04_worker_role.sql`                             | `lead_hunter_worker` role, column grants, worker-only policies                                                                             |
| `05_harden_public_function_execute.sql`          | Revokes `PUBLIC` execute on the two share-link functions only; explicit grants to `anon`, `authenticated`, `service_role` (owner-approved) |
| `05_rollback_harden_public_function_execute.sql` | Gives `PUBLIC` execute back on those two functions                                                                                         |
| `seed/legacy_contacted_prospects.sql`            | The 6 old-CSV businesses as previously contacted (idempotent)                                                                              |
| `rollback.sql`                                   | Drops the Phase 1 objects, only while `do_not_contact` is empty                                                                            |
| `tests/rls/lead_hunter/golden_vectors.json`      | Shared phone/email/domain vectors (also reused by Python tests in Phase 2)                                                                 |
| `tests/rls/lead_hunter/harness.mjs`              | Loads existing migrations + proposed SQL into PGlite, exposes `as(actor)`                                                                  |
| `tests/rls/lead_hunter/*.test.mjs`               | One file per task below, run by `node --test`                                                                                              |
| `supabase/verify/03_lead_hunter_readonly.sql`    | Read-only post-apply verification queries                                                                                                  |
| `docs/lead-hunter-phase-1-runbook.md`            | Test-database steps and the production gate                                                                                                |

## Table Design (fixed decisions)

Creation order: `campaigns` → `search_jobs` → `prospects` → `prospect_activities`; `do_not_contact` in Task 3.

**`campaigns`**: `id`; `name text not null`; `offer text`; `target_notes text`; `status text not null default 'draft'` check in (`draft`,`active`,`paused`,`archived`); `created_by uuid`; `created_at`. Descriptive only.

**`search_jobs`**: `id`; `campaign_id bigint references campaigns(id)`; `query text not null`; `city text`; `category text`; `status text not null default 'pending'` check in (`pending`,`running`,`done`,`failed`,`cancelled`); `result_count integer not null default 0`; `error text`; `requested_by uuid` (null when the worker created it); `created_at`, `started_at`, `finished_at`.

**`prospects`**:

- Identity and origin: `id`; `source text not null` (`serpapi`, `legacy_csv`, `manual`); `source_ref text`; `source_url text` (Google Maps or listing URL); `search_job_id bigint references search_jobs(id)`; `campaign_id bigint references campaigns(id)`.
- Business: `business_name text not null`; `category text`; `city text`; `area text`; `address text`; `phone text`; `email text`; `website text`.
- Phase 2 fields: `website_status text not null default 'unknown'` check in (`unknown`,`no_website`,`broken`,`ok`) (the values Lead Hunter's `Lead.website_status` uses; extend by a later migration, not by guessing); `score integer`; `score_reason text` (Lead Hunter's `qualification_reason`); `enrichment jsonb not null default '{}'`.
- Phase 3 field: `draft_en text` (one English draft, plain text, never sent by the database); `draft_updated_at timestamptz` (set by trigger when `draft_en` changes).
- Keys (trigger-filled, no column grant to anyone): `phone_key`, `email_key`, `domain_key` (all `text`, null when blank). Plain indexes on each, not unique.
- State: `status text not null default 'new'` check in (`new`,`reviewed`,`shortlisted`,`contacted`,`replied`,`won`,`lost`,`previously_contacted`,`duplicate`,`do_not_contact`,`archived`); `duplicate_of bigint references prospects(id)` (trigger-set); `notes text`; `created_at`, `updated_at timestamptz`.
- Unique `(source, source_ref)` where `source_ref is not null`. No `delete` grant; retire with `archived`.
- **Not present, on purpose:** any column or status for sending, queueing or scheduling (`sent`, `queued`, `scheduled`, `send_at`, `outbox`, per-channel message bodies, `whatsapp_status`).

**`prospect_activities`**: append-only. `id`; `prospect_id bigint not null references prospects(id) on delete restrict`; `kind text not null` check in (`system`,`call`,`whatsapp`,`email_manual`,`note`,`status_change`,`legacy_contacted`); `channel text`; `outcome text`; `note text` check ≤ 500 chars; `created_by uuid`; `created_at`. Check `((kind in ('system','legacy_contacted')) = (created_by is null))`: system and legacy rows have no author, every staff kind has one. Staff may insert only `call`, `whatsapp`, `email_manual`, `note`, `status_change`, and only with `created_by = auth.uid()`.

**`do_not_contact`**: `id`; `value_type text not null` check in (`phone`,`email`,`domain`); `value text not null`; `reason text not null default 'DO_NOT_CONTACT'`; `source_prospect_id bigint` (plain, **no foreign key**, so no cascade or set-null can ever touch the row); `created_by uuid`; `created_at`. `unique (value_type, value)`. Check constraints force the stored value to equal its own normalization (`phone` = 10 digits, `email` = lower and has `@`, `domain` = non-empty `lh_business_domain` result).

> Deliberate change from Python: Lead Hunter also stores a `('lead', lead_id)` key. That id is a Python-local string with no meaning in Postgres, so it is dropped; `source_prospect_id` records provenance. The phone/email/domain rules are unchanged.

---

### Task 1: Normalization functions and the test harness

**Files:**

- Create: `supabase/proposed/lead-hunter/01_normalization.sql`
- Create: `tests/rls/lead_hunter/golden_vectors.json`, `tests/rls/lead_hunter/harness.mjs`, `tests/rls/lead_hunter/normalization.test.mjs`
- Reference (read only): `D:\PROJECTS\Lead Hunter AI\processing\normalize.py`, `suppression.py`, `tests/test_domains.py`, `tests/test_do_not_contact.py`

**Interfaces:**

- Produces: `public.lh_normalize_phone(text) returns text`, `public.lh_normalize_email(text) returns text`, `public.lh_business_domain(text) returns text`, all `immutable`, return `null` (not `''`) when blank. Each has `revoke execute ... from public, anon, authenticated` and **no grant**; only the definer trigger functions (Task 3) call them.
- `harness.mjs` exports `async function setup(files: string[]): Promise<{ db, as(actor, sql, params?) }>`. `actor` is one of `owner | anon | norole | speaker | admin | superadmin | worker | service`. `worker` is entered with `set session authorization lead_hunter_worker` (not `set role`), because Task 3's `lh_is_do_not_contact` checks `session_user`. Other actors use `set role` plus the existing `request.jwt.claims` stub so `auth.uid()` works. `owner` runs as the superuser session and is the only actor allowed to call the Task 1 functions directly.

- [ ] **Step 1: Write `golden_vectors.json`.** Copy vectors from Lead Hunter's tests; add at least: `+91 98765 43210`, `098765-43210`, `91 9876543210`, `2067256888` → their Python outputs; `"1234"` → `null`; `" A@B.com "` → `a@b.com`; `https://www.kumarpacificmall.com/x?y=1` → `kumarpacificmall.com`; `https://www.facebook.com/shop`, `https://x.justdial.com/a`, `https://g.page/abc`, `https://sub.linktr.ee/z` → `null`. Generate expected values by running the Python functions once (read-only, no DB), not by hand.
- [ ] **Step 2: Write failing test `normalization.test.mjs`.** For every vector: `assert.equal(await call('lh_normalize_phone', input), expected)`; same for email and domain, as `owner`. Add `assert.equal(domain('https://notfacebook.com'), 'notfacebook.com')` (suffix rule matches on a dot boundary only). Add `helpers_not_callable_by_others`: calling any of the three as `anon`, `admin`, `worker` throws `permission denied for function`.
- [ ] **Step 3: Run:** `node --test tests/rls/lead_hunter/normalization.test.mjs`. Expected: FAIL (function does not exist).
- [ ] **Step 4: Implement the three functions in `01_normalization.sql`** (`language sql immutable` or plpgsql) with the shared-host array copied verbatim from `SHARED_HOSTS`. Port `normalize_url` exactly (read it in `normalize.py` first; do not guess its scheme/`www` handling). Add the explicit `revoke`s.
- [ ] **Step 5: Run the test.** Expected: PASS, all vectors.
- [ ] **Step 6: Format** the new `.mjs`/`.json` with Prettier and run `npx prettier --check`.
- [ ] **Step 7: Commit** (only when the owner says so): `feat(db): lead hunter phone/email/domain normalization`.

---

### Task 2: Core tables, RLS and grants

**Files:**

- Create: `supabase/proposed/lead-hunter/02_core_tables.sql`
- Test: `tests/rls/lead_hunter/core_access.test.mjs`

**Interfaces:**

- Consumes: `public.user_roles`.
- Produces: the four tables in "Table Design", RLS enabled, and:
  - `revoke all on <each table> from public, anon, authenticated, service_role` first, then only the grants below. `anon`, `public` and `service_role` get **nothing**, now and after any later `create table` (the revoke runs after each `create`, because Supabase default privileges grant `service_role` everything).
  - `authenticated`: `select` on all four; `insert` on `campaigns`, `search_jobs`; `update` on `campaigns`, `search_jobs`; on `prospects` column-level `insert (source, source_ref, source_url, search_job_id, campaign_id, business_name, category, city, area, address, phone, email, website, website_status, score, score_reason, enrichment, draft_en, notes)` and `update (campaign_id, business_name, category, city, area, address, phone, email, website, source_url, website_status, score, score_reason, enrichment, draft_en, notes, status)`; on `prospect_activities` `insert` only. **No** column grant to anyone on `phone_key`, `email_key`, `domain_key`, `duplicate_of`, `created_at`, `updated_at`, and no `status` on insert (it takes the default `new`).
  - Policies `to authenticated` using `exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('superadmin','admin'))`, matching `20261123000002`. `prospect_activities` insert policy adds `created_by = auth.uid() and kind in ('call','whatsapp','email_manual','note','status_change')`.
  - `service_role`: **no grant on any of the five new tables** (not even `select`). Nothing in Phase 1 needs it. Only `authenticated` staff, the worker role (Task 4) and the database owner can touch them.
  - `updated_at` maintained by a `before update` trigger function (`security definer`, `set search_path = public`, `revoke execute ... from public, anon, authenticated`).

- [ ] **Step 1: Write failing tests** (table-driven over the 4 tables, using `as()`):
  - `anon_and_public_have_no_privilege`: for every new table, `has_table_privilege('anon', t, p)` and `has_table_privilege('public'...)`-equivalent query on `information_schema.role_table_grants` is false for `select, insert, update, delete, truncate, references, trigger`. Same for `has_function_privilege('anon', fn, 'execute')` on every new function.
  - `anon_sees_nothing`: `select count(*)` as `anon` throws `permission denied`; `insert` throws.
  - `no_role_user_sees_zero_rows_and_cannot_write`: a signed-in user with no `user_roles` row gets 0 rows (after the admin inserted one) and an RLS violation on insert.
  - `speaker_has_no_access`: same as no-role.
  - `admin_and_superadmin_can_read_write`: insert a prospect, update its `status` to `reviewed`, insert a `call` activity with `created_by = auth.uid()`.
  - `staff_cannot_write_key_columns`: `insert ... (phone_key)` and `update prospects set duplicate_of = 1` fail with `permission denied for column`.
  - `activity_author_is_the_caller`: as `admin`, `created_by = <another uuid>` fails; `created_by = null` fails; `kind = 'system'` fails; `kind = 'legacy_contacted'` fails; `kind = 'call'` with `created_by = auth.uid()` passes.
  - `nobody_can_delete`: `delete from prospects` as `admin` and `superadmin` → permission denied; `prospect_activities` update/delete denied for the same.
  - `service_role_has_no_access`: for each of the five tables (the list table is checked in Task 3), as `service`: `select`, `insert`, `update`, `delete` and `truncate` all fail with `permission denied for table`, and `has_table_privilege('service_role', t, p)` is false for every privilege `p`. `has_function_privilege('service_role', fn, 'execute')` is false for every new function.
  - `status_values_enforced`: `status = 'queued'` / `'sending'` / `'scheduled'` fails the check constraint.
  - `draft_is_plain_text_only`: `draft_updated_at` changes when `draft_en` changes, and no table has a column whose name matches the Task 6 send-machinery pattern.
- [ ] **Step 2: Run** `node --test tests/rls/lead_hunter/core_access.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement `02_core_tables.sql`** per Table Design, in one `begin; ... commit;`, `create table if not exists`, policies via `drop policy if exists` + `create policy` (the repo's re-runnable style).
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Format and check; commit** (on owner's word): `feat(db): add prospects, activities, search jobs, campaigns`.

---

### Task 3: Do-Not-Contact list, guard trigger, permanence

**Files:**

- Create: `supabase/proposed/lead-hunter/03_do_not_contact.sql`
- Test: `tests/rls/lead_hunter/do_not_contact.test.mjs`

**Interfaces:**

- Consumes: Task 1 functions; Task 2 `prospects`.
- Produces:
  - Table `public.do_not_contact` per Table Design. `revoke all on public.do_not_contact from public, anon, authenticated, service_role` (and the worker role once it exists, in Task 4); then **only** `grant select on public.do_not_contact to authenticated`, with a select policy for `superadmin`/`admin`. No `insert/update/delete/truncate` grant to anyone. `service_role` has no access to this table either (not even `select`).
  - `public.lh_mark_do_not_contact(p_prospect_id bigint) returns json`: `security definer`, `set search_path = public`. `revoke execute ... from public, anon`; `grant execute ... to authenticated`. First statement raises `42501` unless `auth.uid()` has role `superadmin` or `admin` in `user_roles` (so `speaker` and no-role are refused even though they hold the grant). Raises `22023` ("prospect has no phone, email or website domain; archive it instead") when the prospect has no non-null key. Otherwise inserts the prospect's own non-null `phone_key`, `email_key`, `domain_key` with `on conflict (value_type, value) do nothing`, **then** sets `status='do_not_contact'` (list first, so the block holds if the update fails). Returns `{ "keys_added": n }`. This is the **only** way keys enter the list.
  - `public.lh_is_do_not_contact(p_phone text, p_email text, p_website text) returns boolean`: `security definer`, `stable`, `set search_path = public`. `revoke execute ... from public, anon`; `grant execute ... to authenticated` (worker grant added in Task 4). Body first checks the caller: allowed only if `auth.uid()` has role `superadmin`/`admin`, **or** `pg_has_role(session_user, 'lead_hunter_worker', 'member')`; otherwise raises `42501`. So `speaker`, no-role and `anon` cannot use it even where a grant exists. It normalizes with Task 1 functions and checks any key.
  - Trigger functions `lh_prospects_guard`, `lh_dnc_immutable`, `lh_dnc_no_truncate`, `lh_dnc_propagate`: all `security definer`, `set search_path = public`, `revoke execute ... from public, anon, authenticated`, no grants. Triggers:
    - `lh_dnc_immutable` `before update or delete` on `do_not_contact`, `lh_dnc_no_truncate` `before truncate` (statement level): both `raise exception 'do_not_contact is permanent' using errcode = '42501'`.
    - `lh_dnc_propagate` `after insert` on `do_not_contact`: set `status='do_not_contact'` on every existing prospect whose keys match the new entry (their own keys are **not** copied).
    - **`lh_prospects_guard`** `before insert or update of phone, email, website, status` on `prospects`. Because generated columns are unavailable in `BEFORE` triggers, it computes `NEW.phone_key`, `NEW.email_key`, `NEW.domain_key` itself from `NEW.phone`, `NEW.email`, `NEW.website`. Then, in this order:
      1. If `OLD.status = 'do_not_contact'` (update): raise if `NEW.status` differs, or if any of the three keys changed ("contact details of a refused prospect are frozen").
      2. `dnc_match` = any of the three keys is on the list.
      3. If `NEW.status = 'do_not_contact'` and not `dnc_match`: raise `42501` ("use lh_mark_do_not_contact"). So a direct staff set (insert or update) is **rejected** unless the keys are already listed.
      4. If `dnc_match`: force `NEW.status := 'do_not_contact'`, `NEW.duplicate_of := null`, stop.
      5. Duplicate check, run on insert, on any change to a key, and when `NEW.status = 'duplicate'` is requested: find the lowest-id **older** prospect (`id < NEW.id`, **any status including `duplicate`**, same `phone_key`, `email_key` or `domain_key`; `NEW.id` is already set because identity defaults run before `BEFORE` triggers). If found and the row is `new` or `duplicate`: `status := 'duplicate'`, `duplicate_of := coalesce(m.duplicate_of, m.id)` where `m` is the matched row, so `duplicate_of` always points at the **original** prospect, never at another duplicate (a chain A ← B ← C is stored as B → A and C → A). If found and the row is in any other status (staff-progressed, `previously_contacted`, …): leave status unchanged, `duplicate_of := null`. If **not** found and the row was `duplicate`: `status := 'new'`, `duplicate_of := null` (a corrected typo un-flags it). **Whenever `OLD.status = 'duplicate'` and `NEW.status` is any other status** (staff sets `new`, `reviewed`, `archived`, …): `duplicate_of := null`. If `NEW.status = 'duplicate'` was requested with no match: raise `22023`.
- The list is checked with the table owner's privileges (definer), so a worker with no privilege on `do_not_contact` is still blocked by it.

- [ ] **Step 1: Write failing tests:**
  - `dnc_matches_phone_variants`: refuse a prospect with phone `+91 98765 43210`; a new prospect with `098765-43210` lands as `do_not_contact`.
  - `dnc_matches_email_and_domain`: same for `A@B.com` vs `a@b.com`, and for `https://www.shop.in/x` vs `http://shop.in`.
  - `shared_host_does_not_block_other_business`: refuse a prospect whose website is `https://facebook.com/a`; a different business with `https://facebook.com/b` stays `new` and is not `duplicate`.
  - `matched_prospect_contacts_not_copied`: prospect B matches refused A by phone and carries `agency@x.com` and its own website; after insert `do_not_contact` has no row for B's email or domain and its row count is unchanged.
  - `staff_cannot_set_dnc_directly`: as `admin`, `insert ... status` is not grantable, so insert a normal prospect and `update prospects set status='do_not_contact'` on it → raises, list unchanged; the same update on a prospect whose phone is already listed succeeds (equals the auto-block). `lh_mark_do_not_contact(id)` as `admin` adds its keys and sets the status. `lh_mark_do_not_contact` on a prospect with no phone/email/website raises `22023`.
  - `dnc_propagates_to_existing_prospects`: two existing prospects, one shares the phone; marking the other refused flips both to `do_not_contact`, and only the marked one's keys were added.
  - `update_to_refused_phone_is_blocked`: a `new` prospect updated to a listed phone / email / website becomes `do_not_contact`.
  - `update_to_known_phone_becomes_duplicate`: a `new` prospect updated to the phone of an older prospect becomes `duplicate` with `duplicate_of` set; fixing the phone back returns it to `new` with `duplicate_of` null; a `shortlisted` prospect updated the same way keeps its status.
  - `duplicate_matches_duplicate_rows_and_points_to_original`: A (`new`); B inserted with A's phone → `duplicate_of = A`; C inserted with B's **email only** (A has a different email) → `status = 'duplicate'`, `duplicate_of = A` (not B). Also the same through an `update` of C's email on an existing `new` row.
  - `duplicate_of_cleared_when_status_leaves_duplicate`: for each target status `new`, `reviewed`, `shortlisted`, `archived`: a `duplicate` row updated to that status as `admin` ends with `duplicate_of is null`; a `duplicate` row that stays `duplicate` keeps it.
  - `refused_prospect_contacts_frozen`: update of `phone`, `email` or `website` on a `do_not_contact` prospect raises, as `admin` **and as `owner`** (the database owner is not exempt: the trigger, not the grants, is what is under test).
  - `dnc_status_cannot_be_reverted`: `update prospects set status='new'` on a `do_not_contact` prospect raises, as `admin` **and as `owner`** (the database owner is not exempt: the trigger, not the grants, is what is under test).
  - `dnc_is_immutable_for_every_role`: `update`, `delete`, `truncate`, and `insert ... on conflict (value_type,value) do update` each fail for `admin`, `superadmin` **and `owner`** (the table owner/superuser, so the triggers are really exercised) and for `service` (denied by grant). Deleting the source prospect fails for non-owners (no grant); as `owner` it succeeds but the list row remains, because there is no foreign key.
  - `dnc_direct_insert_is_denied`: direct `insert into do_not_contact` as `admin` fails.
  - `dnc_function_and_table_access_matrix`: for each of `anon`, `norole`, `speaker`: `select from do_not_contact` is denied or returns 0 rows; `lh_mark_do_not_contact` raises or is denied; `lh_is_do_not_contact` raises or is denied. For `admin` and `superadmin`: `select` works, `lh_is_do_not_contact('9876543210', null, null)` works, `lh_mark_do_not_contact` works. `has_function_privilege('anon', ...)` and `('public' via aclexplode)` are false for all five new functions.
  - `dnc_check_constraints_reject_unnormalized`: as `owner`, `value_type='phone'`, `value='+91 98765 43210'` fails the check.
  - `legacy_match_is_duplicate_not_dnc`: a `previously_contacted` prospect and a newly inserted one with the same phone → the new one is `duplicate` with `duplicate_of` set, not `do_not_contact`.
- [ ] **Step 2: Run** `node --test tests/rls/lead_hunter/do_not_contact.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement `03_do_not_contact.sql`** per the Interfaces block, including every explicit `revoke`/`grant`.
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Format and check; commit** (on owner's word): `feat(db): permanent do-not-contact list`.

---

### Task 4: Least-privilege worker role

**Files:**

- Create: `supabase/proposed/lead-hunter/04_worker_role.sql`, `05_harden_public_function_execute.sql`, `05_rollback_harden_public_function_execute.sql`
- Test: `tests/rls/lead_hunter/worker_role.test.mjs`, `tests/rls/lead_hunter/public_function_hardening.test.mjs`
- Test: `tests/rls/lead_hunter/worker_role.test.mjs`

**Interfaces:**

- Consumes: Tasks 2 and 3 objects.
- Produces: role `lead_hunter_worker` (`nologin`, `nobypassrls`, `nosuperuser`, created in a `do $$ ... if not exists` block; **no password in git**: the owner sets login and password manually, later, outside the repo). Grants, and nothing else:
  - `usage` on schema `public`.
  - `prospects`: `select`; column-level `insert (source, source_ref, source_url, search_job_id, campaign_id, business_name, category, city, area, address, phone, email, website, website_status, score, score_reason, enrichment, draft_en)` (**no** `status`, no `duplicate_of`, no key columns, no `notes`); column-level `update (category, city, area, address, phone, email, website, source_url, website_status, score, score_reason, enrichment, draft_en)`.
  - `prospects` policies `to lead_hunter_worker`: select `using (true)`; insert `with check (status in ('new','duplicate','do_not_contact'))` (the check sees the row after the guard trigger, see technical rule 3; the worker cannot name a status or `duplicate_of` because it has no column grant on them); update `using (status in ('new','duplicate'))` `with check (status in ('new','duplicate','do_not_contact'))`. Result: with no `status` column grant, every worker insert starts as `new`; the guard trigger may turn it into `duplicate` or `do_not_contact`; the worker can never choose a status or set `duplicate_of`.
  - `search_jobs`: `select`; `insert (campaign_id, query, city, category)` with policy `with check (status = 'pending' and requested_by is null)` (no `status` or `requested_by` column grant, so the defaults apply); `update (status, result_count, error, started_at, finished_at)`.
  - `campaigns`: `select` only.
  - `prospect_activities`: `select`; `insert (prospect_id, kind, channel, outcome, note)` with policy `with check (kind = 'system' and created_by is null)`.
  - `do_not_contact`: **no table privilege** (explicit `revoke all ... from lead_hunter_worker`); `execute` on `lh_is_do_not_contact(text,text,text)` only.
  - `revoke execute` from the worker on every other new function.
  - Explicitly **no** privileges on any pre-existing table (`leads`, `clients`, `lead_activities`, `proposals`, `invoices`, `projects`, `bank_accounts`, `sent_emails`, `notifications`, `user_roles`, `fcm_tokens`, `reviews`, `decisions`, `client_checklists`, …), `storage.*`, `auth.*`.

- [ ] **Step 1: Write failing tests** (as `worker`):
  - `worker_can_do_its_job`: insert a prospect without `status` (lands `new`), update `score`, `score_reason`, `website_status`, `draft_en`, insert a `system` activity, create a search job `(query, city, category, campaign_id)` (lands `pending`, `requested_by` null) and update its `status` to `done`, call `lh_is_do_not_contact('9876543210', null, null)`.
  - `worker_insert_is_new_only`: `insert ... (status)` fails with `permission denied for column status`; `insert ... (duplicate_of)` and `(phone_key)` fail the same way; `insert ... (notes)` fails.
  - `worker_insert_matching_dnc_becomes_dnc_row`: worker inserts a prospect with a listed phone → the row is stored as `do_not_contact` (the insert succeeds; the trigger read the list although the worker has no privilege on it). Own keys of that row are not added to the list.
  - `worker_insert_matching_older_prospect_becomes_duplicate`: stored as `duplicate`, `duplicate_of` set by the trigger, not the worker.
  - `worker_update_of_phone_reruns_guards`: updating `phone` on a `new` row to a listed value flips it to `do_not_contact`; to an older prospect's value flips it to `duplicate`.
  - `worker_cannot_fake_contact`: activity `kind='call'` fails; `kind='legacy_contacted'` fails; `status='contacted'` fails (no column grant); update of a `shortlisted` row matches no rows (policy).
  - `worker_cannot_read_or_write_dnc`: `select * from do_not_contact` denied; `insert` denied; `lh_mark_do_not_contact` denied; the three Task 1 helpers denied.
  - `worker_cannot_touch_old_tables`: for every pre-existing public table (enumerate `pg_tables` at test time, excluding the five new ones), `has_table_privilege('lead_hunter_worker', t, 'select,insert,update,delete')` is false and `select count(*)` is `permission denied`. Also catches any future table created without an explicit grant.
  - `worker_cannot_delete_or_truncate`: both denied on every new table.
  - **`worker_cannot_use_old_public_functions`**: enumerate every function in schema `public` that is **not** one of the Phase 1 functions and not extension-owned (`pg_proc` joined to `pg_depend`). For each, assert `has_function_privilege('lead_hunter_worker', oid, 'execute')` is `false`, **except** names in an explicit `ALLOWED_OLD_FUNCTIONS` list that starts **empty**. For every zero-argument function that the worker can execute, additionally call it as `worker` and assert it raises or returns no rows. (This is the data-read/data-change proof for old functions such as the share-token RPCs, `list_users_with_roles`, `set_user_role`, `decision_accuracy`, `log_lead_activity`.)
  - `worker_role_flags`: `pg_roles`: `rolbypassrls = false`, `rolsuper = false`, `rolcanlogin = false`.
- [ ] **Step 2: Run** `node --test tests/rls/lead_hunter/worker_role.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement `04_worker_role.sql`.** Keep the worker's table and function list in this one file so a reviewer can audit it at a glance.
- [ ] **Step 4: Run tests.** Expected: everything PASS **except possibly** `worker_cannot_use_old_public_functions`, which is the measurement.
- [ ] **Step 5: `05_` hardening (owner-approved after the measurement showed two open functions).** Write `05_harden_public_function_execute.sql`: `revoke execute ... from public` on `get_invoice_with_client(bigint, text)` and `get_proposal_with_lead(bigint, text)` only, then `grant execute ... to anon, authenticated, service_role`. No function body, table or other function changes. Write `05_rollback_harden_public_function_execute.sql` (`grant execute ... to public`). `ALLOWED_OLD_FUNCTIONS` stays empty, and `worker_role.test.mjs` loads `05_`. In `public_function_hardening.test.mjs` (new; `npm test` does not cover share links):
  - `hardening_changes_only_the_two_functions_and_removes_only_public`: snapshot every public function (ACL, body hash, security-definer flag, config) and every public table/sequence ACL before and after; only the two ACLs change, and only by dropping the `PUBLIC` entry; the three roles are explicitly granted.
  - `valid_token_returns_data_for_anon_authenticated_and_service_role`: seeded invoice (with client) and proposal (with lead) are returned to `anon`, an authenticated no-role user, a speaker, an admin and `service_role`.
  - `wrong_or_null_token_returns_nothing`: wrong, empty, null, wrong-case and the other document's token, plus right token with wrong id, return null; a null token never matches a row that has no token.
  - `worker_gets_permission_denied`: the worker gets `permission denied for function` on both.
  - `running_05_twice_is_clean` and `rollback_restores_public_execute_and_is_repeatable` (rollback restores the original ACLs exactly, twice in a row, and the hardening applies again afterwards).
- [ ] **Step 6: Format and check; commit** (on owner's word): `feat(db): least-privilege role for the lead hunter worker`.

---

### Task 5: Seed the 6 previously contacted businesses

**Files:**

- Create: `supabase/proposed/lead-hunter/seed/legacy_contacted_prospects.sql`
- Test: `tests/rls/lead_hunter/legacy_seed.test.mjs`
- Input (read only): `D:\PROJECTS\Lead Hunter AI\docs\old-contacted-leads.csv`

**Interfaces:**

- Consumes: Task 2 tables, Task 3 triggers. The seed runs as the owner (bypasses RLS and column grants), the only role that may write `kind='legacy_contacted'`.
- Produces: 6 `prospects` rows with `source='legacy_csv'`, `source_ref` = the CSV row number (`1`..`6`, making the seed idempotent through the unique `(source, source_ref)` index), `status='previously_contacted'`, `website` null for all six, and for each a `prospect_activities` row `kind='legacy_contacted'`, `created_by` null, `channel` from the CSV (`whatsapp` or `email`), `note='Imported from old-contacted-leads.csv'`. Activity lookup uses a subquery on `(source, source_ref)`. **Not** inserted into `do_not_contact`: previously contacted is not a refusal.

- [ ] **Step 1: Write failing tests:**
  - `seed_creates_exactly_six`: after the seed, `count(*) where source='legacy_csv'` is 6, each `previously_contacted`, each with exactly one `legacy_contacted` activity.
  - `seed_is_idempotent`: run twice, still 6 prospects and 6 activities.
  - `seed_keys_are_normalized`: all 6 have a non-null `phone_key`; exactly 2 have an `email_key` (`info@kumarpacificmall.com`, `teethbythukral@gmail.com`); `Kumar Pacific mall` has `phone_key='2067256888'`; `Teeth` has `domain_key is null` (a Gmail address never yields a domain key).
  - `punebest_has_no_domain_key`: the row named `Punebestdentist.com, Dental Clinic, Kharadi` has `domain_key is null` and `website is null` (no domain is inferred from the business name; the owner will supply the real website later), and its full comma-containing name imported intact.
  - `seed_not_in_dnc`: `count(*) from do_not_contact` is 0.
  - `seed_blocks_recontact_as_duplicate`: inserting a new prospect with phone `+91 97647 53355` (Flavours Street Cafe) lands as `duplicate`, `duplicate_of` = the legacy row.
- [ ] **Step 2: Run** `node --test tests/rls/lead_hunter/legacy_seed.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Generate the seed SQL from the CSV with a throwaway script** (parse with a real CSV parser; do not hand-copy); commit the generated SQL, not the script. Business names are public listings; the SQL contains only those 6 rows.
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Format and check; commit** (on owner's word): `feat(db): seed six previously contacted prospects`.

---

### Task 6: Isolation and "no auto-send" guard tests, rollback

**Files:**

- Create: `tests/rls/lead_hunter/isolation.test.mjs`, `supabase/proposed/lead-hunter/rollback.sql`

**Interfaces:**

- Consumes: everything above.
- Produces: `rollback.sql` that drops the five tables, the functions, the triggers and the worker role **only if** `(select count(*) from do_not_contact) = 0`, otherwise `raise exception 'do_not_contact has rows; refusing to drop'`.

- [ ] **Step 1: Write failing tests:**
  - `old_tables_unchanged`: before applying the Phase 1 files, snapshot for every existing public table: columns (`information_schema.columns`), constraints, indexes, policies (`pg_policies`), table grants (`information_schema.role_table_grants`), trigger names. Apply `01`-`04` and the seed. Snapshot again for the same table list. `assert.deepEqual(before, after)`. (Function privileges are excluded here; they are covered by Task 4 and `05_`.)
  - `no_send_machinery`: for the five new tables, no column name matches `/(^|_)(send|sent|queue|queued|schedule|scheduled|send_at|outbox|template_body|message_body|whatsapp_status)(_|$)/`, and no `check` constraint on any `status` column lists `sending`, `queued` or `scheduled`. `draft_en` and `draft_updated_at` are allowed and are the only draft fields.
  - `no_new_functions_call_out`: no function in the Phase 1 files uses `http`, `net.`, `pg_net`, or `dblink` (search `pg_proc.prosrc` for the new `lh_*` functions).
  - `every_new_function_has_explicit_privileges`: for each new function, `proacl` is not null (an explicit ACL was written) and contains no `=X/` entry (no `PUBLIC` execute) and no `anon`.
  - `rollback_refuses_when_dnc_has_rows`: after one refusal exists, `rollback.sql` raises; with an empty list it succeeds and `old_tables_unchanged` still passes.
  - `all_files_rerun_cleanly`: apply the four SQL files twice in sequence; the second run raises nothing and row counts are unchanged.
- [ ] **Step 2: Run** `node --test tests/rls/lead_hunter/isolation.test.mjs`. Expected: FAIL (rollback missing).
- [ ] **Step 3: Implement `rollback.sql`.**
- [ ] **Step 4: Run the full suite:** `node --test tests/rls/lead_hunter/*.test.mjs` and the existing `npm test`. Expected: all PASS, existing tests unaffected.
- [ ] **Step 5: Format and check; commit** (on owner's word): `test(db): lead hunter isolation and rollback guards`.

---

### Task 7: Runbook and production gate

**Files:**

- Create: `docs/lead-hunter-phase-1-runbook.md`, `supabase/verify/03_lead_hunter_readonly.sql`

**Interfaces:**

- Consumes: all of the above.
- Produces: a written, ordered procedure; read-only SQL that lists the five tables, their RLS flags and policies, per-column grants on `prospects`, the worker role's grants, the guard trigger names, `select count(*)` per table, and every function in `public` whose `execute` is open to `PUBLIC` or `anon` (the owner runs this themselves, in the Supabase SQL editor, only when they choose).

- [ ] **Step 1: Write the runbook** with these gates, in this order, each needing the owner's explicit yes before the next:
  1. **PGlite suite green** (Tasks 1-6). This is the only environment this plan touches, and the only test database until Phase 2.
  2. **Before Phase 2 only:** the owner creates a new empty Supabase project `lead-hunter-test` (not `meteoric-staging`, which is being removed; not production), after a separate "haan". Never a project that holds real leads.
  3. Apply `01`-`05` to `lead-hunter-test` in order (`05_` goes on `lead-hunter-test` first, before anything else), then the seed; run `03_lead_hunter_readonly.sql`; open an invoice share link and a proposal share link on that project to confirm they still load; re-run the access matrix with a real admin, a speaker and a no-role account.
  4. Confirm in the dashboard (not code) that the worker role has no login yet and the Data API does not expose `do_not_contact` to `anon`.
  5. **Production**: separate sign-off from the owner, in particular for `05_` (it changes function privileges on live share-link functions). Only then copy files to `supabase/migrations/` with real timestamps (after `20261123000003`), apply, run verify, and keep both rollback files (`rollback.sql`, `05_rollback_harden_public_function_execute.sql`) ready. **Immediately after applying `05_`, open one real invoice share link and one real proposal share link and confirm both load**; if either fails, run `05_rollback_harden_public_function_execute.sql` at once.
- [ ] **Step 2: Write `03_lead_hunter_readonly.sql`** and confirm by grep that it contains none of `insert|update|delete|create|alter|drop|grant|revoke|truncate` (as statements; `pg_catalog` column names are fine).
- [ ] **Step 3: Run** `npx prettier --check docs/lead-hunter-phase-1-runbook.md`. Expected: pass.
- [ ] **Step 4: Stop.** Hand the runbook to the owner. Do not apply anything.
- [ ] **Step 5: Commit** (on owner's word): `docs(db): lead hunter phase 1 runbook`.

---

## Out of scope for Phase 1

- Python worker code, Railway/Vercel changes, Admin UI or API routes (`app/admin/*`, `app/api/admin/*`), mobile app.
- Moving existing Neon data, or the `leads.db` / Google Sheets history, into Supabase.
- Creating the worker's login or password (owner does this later, outside git).
- Any real Supabase project: no SQL, no migration, no branch or project creation.

## Decisions recorded (owner, 2026-11-29)

- Test database: **PGlite only** for now. `meteoric-staging` is not a test target. A new empty `lead-hunter-test` Supabase project comes before Phase 2, after a separate owner "haan".
- `Punebestdentist.com Dental Clinic, Kharadi` gets **no domain key** until the owner supplies the real website.
- Railway: the owner checks the dashboard.

## Self-Review

- **Spec coverage:** new tables (Tasks 2, 3); cold prospects separate (Global Constraints, Task 6 `old_tables_unchanged`); staff-only, admin/superadmin only (Task 2); permanent DNC on phone/email/domain with no removal path (Task 3); staff cannot hand-set DNC and list-matched rows do not spread (Task 3); explicit revokes and role-checked functions (Tasks 1-4, Task 6 `every_new_function_has_explicit_privileges`); worker least privilege, `new`-only inserts, search jobs, no `duplicate_of` (Task 4); duplicate and DNC checks on update (Task 3, Task 4); Phase 2/3 columns without send fields (Table Design, Task 6 `no_send_machinery`); campaign references (Table Design); activity author rules (Task 2); old public functions (Task 4, optional `05_`); 6 phones / 2 emails and no Punebestdentist domain (Task 5); PGlite-only test bed and `lead-hunter-test` gate (Task 7).
- **Type consistency:** `lh_normalize_phone/email`, `lh_business_domain`, `lh_is_do_not_contact`, `lh_mark_do_not_contact`, the status and `kind` value lists, and column names are defined once above and reused unchanged in later tasks.
- **Known limits:** a Postgres superuser or table owner can still alter schema or disable triggers; "permanent" means no application, API or `service_role` path. A refused prospect's contact fields are frozen, but a **new** prospect can still be created with a never-seen phone; only listed keys block. The duplicate check flags the newer row only, so staff-progressed rows are never hidden.
