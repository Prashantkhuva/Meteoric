# Lead Hunter Phase 1: test-database runbook and production gate

Plan: `docs/superpowers/plans/2026-11-29-lead-hunter-phase-1-database.md`. All SQL lives in `supabase/proposed/lead-hunter/` and is **not** in `supabase/migrations/`, so no tool applies it by accident.

Rules for every gate: each gate needs the owner's explicit yes before the next one starts. No `.env` file is read. Nothing is pushed, merged or deployed by this runbook.

## Gate 1: PGlite suite (the only environment used so far)

PGlite is an in-process PostgreSQL with Supabase stand-ins (`tests/rls/stubs.sql`). It proves SQL and policy logic. It does not prove live project settings.

```
npm i --no-save @electric-sql/pglite     # once; does not touch package.json
node --test tests/rls/lead_hunter/*.test.mjs
npm test                                  # existing suite; it does NOT cover share links
```

Expected: every test passes (`fail 0`). The share-link behaviour is covered by `tests/rls/lead_hunter/public_function_hardening.test.mjs`, not by `npm test`.

## Gate 2: the test database (before Phase 2 only)

- **Until Phase 2, the test database is PGlite only.**
- `meteoric-staging` is being removed. It is **not** a test target. Production is **not** a test target. No project that holds real leads is a test target.
- Before Phase 2, the owner creates a **new, empty** Supabase project named `lead-hunter-test`, after a separate "haan". Nothing in this plan creates a Supabase project.

## Gate 3: apply to `lead-hunter-test`

The new project is empty, so first bring it to the same state as the real schema: apply the repo's `supabase/migrations/` in order (they create `user_roles`, `leads`, `proposals`, `invoices`, the share-link functions and the rest). Then, in this order:

1. `01_normalization.sql`
2. `02_core_tables.sql`
3. `03_do_not_contact.sql`
4. `04_worker_role.sql`
5. `05_harden_public_function_execute.sql` — **applied here first**, before production. It only changes who may run the two share-link functions.
6. `seed/legacy_contacted_prospects.sql` (the 6 old-CSV businesses as previously contacted)

Then:

- Run `supabase/verify/03_lead_hunter_readonly.sql` (select statements only). Expected: all five tables have RLS on and not forced; `anon` and `service_role` appear in no table or column grant; the worker role has no login, no superuser, no bypass of RLS and no memberships; `do_not_contact` shows select for `authenticated` only; counts are prospects 6, prospect_activities 6, do_not_contact 0; query 8 lists only the two share-link functions, via `anon`; query 9 shows no `=X/` (PUBLIC) entry on them.
- **Open one invoice share link and one proposal share link** on `lead-hunter-test` (seed a client, an invoice and a proposal with a `share_token` first if the project is empty). Both must load. This is the manual check that `05_` did not break the public pages.
- Re-run the access matrix with a real admin, a speaker and a no-role account: only the admin sees any prospect row; the speaker and the no-role account see none; none of them can add to or change `do_not_contact` except through `lh_mark_do_not_contact` (admin only).
- In the dashboard (not in code) confirm the worker role has no login yet and that the Data API does not expose `do_not_contact` to `anon`.
- Rollback rehearsal: `05_rollback_harden_public_function_execute.sql` brings back the original privileges; `rollback.sql` refuses while `do_not_contact` has rows and otherwise removes the Phase 1 objects.

## Gate 4: production (separate sign-off)

Only after the owner's separate "haan", and not before Gate 3 has passed:

1. Take a database backup point (Supabase dashboard).
2. Copy the files to `supabase/migrations/` with real timestamps later than `20261123000003`, in the order above (`01`-`04`; the seed only if wanted).
3. Apply `01`-`04`. Run `03_lead_hunter_readonly.sql`.
4. **`05_harden_public_function_execute.sql` needs its own, separate approval**, because it changes who can run two live share-link functions. Apply it, then **immediately open one real invoice share link and one real proposal share link** and confirm both load. If either fails, run `05_rollback_harden_public_function_execute.sql` at once and report.
5. Keep `rollback.sql` and `05_rollback_harden_public_function_execute.sql` ready.

## Not part of Phase 1

The worker's login and password (the owner sets them later, outside git), the Python worker, the Admin UI and API routes, moving Neon data into Supabase. Punebestdentist.com Dental Clinic, Kharadi has no domain key until the owner gives the real website.
