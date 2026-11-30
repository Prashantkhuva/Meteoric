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

Real PostgreSQL 17 check (rollback with a non-superuser owner, like Supabase's `postgres` role): the test `pg17_rollback.test.mjs` starts `embedded-postgres` inside `.tmp/` and skips itself if the packages are missing.

```
npm i --no-save embedded-postgres@17.12.0-beta.19 pg
node --test tests/rls/lead_hunter/pg17_rollback.test.mjs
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

## For Phase 2: where the SQL now differs from Python

Lead Hunter's Python (`processing/normalize.py`, `suppression.py`, dedup) has **not** been changed. When the worker is written, copy these SQL rules into Python, or let the database be the only judge (the worker already calls `lh_is_do_not_contact` and inserts through the guard trigger). Until then Python and SQL disagree here:

1. **Website key** is built only from a real domain: dot-separated labels ending in letters (`.com`, `.in`, `.co.in`) or punycode (`xn--...`). "N/A", "-", "none", `localhost`, IP addresses and names with underscores give **no** key. Python gives a key for any host. A `:port` is allowed and kept in the key (as in Python), but the shared-host test uses the host without the port.
2. **More shared hosts** give no key: `exportersindia.com`, `aajjo.com`, `tradeford.com`, `go4worldbusiness.com`, `wa.link`, `fb.com`, `fb.me` (and their subdomains). They are not in Python's `SHARED_HOSTS`.
3. **Email key** exists only if the value contains an `@` (Python keys any non-blank text, so "N/A" would block every prospect with it).
4. **Invisible characters**: leading and trailing non-breaking spaces (U+00A0, U+2007, U+202F), zero-width space, non-joiner and joiner (U+200B-U+200D), word joiner (U+2060) and BOM (U+FEFF) are removed from email and website before matching. Python's `strip()` removes the non-breaking spaces but **not** the zero-width characters.
5. **Phone field holds one number.** A value containing `/`, `,` or `;`, or with more than 13 digits, is rejected with `phone must be one number: no "/", "," or ";" and at most 13 digits` (on prospect insert, on a phone update and in `lh_is_do_not_contact`). Python silently keeps the last ten digits. The worker must split such listings into separate prospects.
6. **Duplicates**: a `duplicate` row never becomes `new` by itself (editing or emptying its phone, email or website changes nothing about its status or `duplicate_of`); only an admin moves it out, which clears `duplicate_of`. A `new` row that matches a row in `contacted`, `replied`, `won`, `lost` or `previously_contacted` is a duplicate of that row whichever came first, when it is inserted, edited, set back to `new`, or when the other row later gets one of those statuses. `duplicate_of` always points at the original, never at another duplicate.
7. **No `('lead', lead_id)` key**: that id only exists in Python; the database records `source_prospect_id` instead.
8. **`duplicate_of` is always the real original**: a row is never its own original (matching skips rows whose original is the row itself), and when an original becomes a duplicate, the rows that pointed at it move to its original, so no chain and no cycle. A `new` row also becomes a duplicate of a `do_not_contact` row it matches (rows that were only blocked by a list match included, which is how an unlisted agency email is caught), whether that row came first or later. No key is ever copied onto the list by this.

The golden vectors in `tests/rls/lead_hunter/golden_vectors.json` come from Python and still pass because they only hold valid inputs; the stricter cases are tested in `normalization.test.mjs`, `guard_rules.test.mjs` and `do_not_contact.test.mjs`.

## For Phase 3: before Send

The database does **not** make every matching row a duplicate: `shortlisted` and `reviewed` rows (and `archived` ones) stay as they are even when they match a contacted or refused business. So the Send step (a person sends by hand, Phase 3) must check the database itself, not trust the status of the row in front of it:

- **Keep Send disabled** if any other row with the same phone key, email key or website domain key is in `contacted`, `replied`, `won`, `lost`, `previously_contacted` or `do_not_contact`, or if `lh_is_do_not_contact(phone, email, website)` is true.
- The match uses the stored `phone_key`, `email_key` and `domain_key` columns, with the same rules as the guard trigger (a missing key never matches).
- This holds whatever the row's own status is, and also for a row that is still `new` while a later change is pending.

## Not part of Phase 1

The worker's login and password (the owner sets them later, outside git), the Python worker, the Admin UI and API routes, moving Neon data into Supabase. Punebestdentist.com Dental Clinic, Kharadi has no domain key until the owner gives the real website.

## Production status (30 Nov 2026)

- Production project `hlxjljckxthmtssqrzwo`: `01`-`04` and the legacy seed are applied. The five migrations are in production history with the file-name versions `20261130001601`, `20261130001628`, `20261130001712`, `20261130001727`, `20261130001738`.
- Not applied yet: `05_harden_public_function_execute.sql`. It needs its own approval, then one invoice share link and one proposal share link must be checked right after it.
- The five files in `supabase/migrations/` are byte-identical copies of the proposed files. `tests/rls/lead_hunter/migration_copies.test.mjs` checks this.
- Production history ends at `20261009000001`. These 20 local migrations come after it and are not in production history: `20261012000001`, `20261017000001`, `20261018000001`, `20261121000001`-`20261121000003`, `20261122000001`-`20261122000007`, `20261122000011`, `20261122000013`, `20261122000014`, `20261122000016`, `20261123000001`-`20261123000003`.
- Tests: `tests/rls/lead_hunter/harness.mjs` skips `<digits>_lh_` files in `supabase/migrations/` and loads the proposed files instead, so no Lead Hunter file runs twice. `tests/rls/lead_hunter/fresh_migrations.test.mjs` checks that a fresh database runs every migration, Lead Hunter copies included, with no failure, and gives prospects 6, prospect*activities 6, do_not_contact 0 and 16 `lh*` functions.
- Open: `05` is still to be applied (see above). The production-history claim above was given by the owner and was not checked from this repo.
