# Lead Hunter Phase 2: Python worker writes to Supabase prospects

> **Status: draft for review.** Docs only. No code, no database command, no push. Nothing here is built until the owner approves this plan and the gates below are passed in order.

**Goal:** Let the existing Lead Hunter Python code find businesses with SerpAPI and store them as cold prospects in the Supabase tables created in Phase 1, through the least-privilege role `lead_hunter_worker`. Refused businesses are blocked by the database, not by Python.

**Architecture:** Discovery stays in Python (`discovery/serpapi_search.py`). A new store module writes each result to Supabase using the worker role. The guard trigger from Phase 1 (`03_do_not_contact.sql`) decides `new`, `duplicate` or `do_not_contact`. Python does not copy the SQL normalisation rules; the database is the final judge. Sending stays manual, as in stage 10 of `main.py` today.

**Tech stack:** Python 3 with `psycopg2` (already in `requirements.txt`), PostgreSQL 17 (Supabase). Tests: the existing `tests/rls/lead_hunter/` PGlite suite for the database side, and pytest for the Python side.

**Spec:** `docs/lead-hunter-phase-1-runbook.md` (Phase 2 section and the eight SQL-versus-Python differences), `docs/superpowers/plans/2026-11-29-lead-hunter-phase-1-database.md`, and the Phase 1 SQL in `supabase/proposed/lead-hunter/`.

## Decisions taken so far

| #   | Question                                                 | Decision                                                                                                                                                       |
| --- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Where does the worker write?                             | Supabase `prospects`. The Neon pipeline (`leads`, `approvals`, `followups`) keeps running as it does now.                                                      |
| 2   | What happens to the Neon refused list?                   | Its entries are copied once into Supabase `do_not_contact`. After that the worker checks only the Supabase list. Nothing is copied yet; see "Neon copy" below. |
| 3   | How are the eight SQL-versus-Python differences handled? | The database is the final judge. `processing/normalize.py` and `processing/deduplicate.py` keep their current behaviour.                                       |
| 4   | Which stages move to the worker?                         | Discovery, normalisation of the stored fields, and insert. Website check, scoring, AI drafts and the approval queue stay where they are.                       |
| 5   | How does it run?                                         | Manually from the terminal, as `python main.py` runs today. No scheduler.                                                                                      |

## Global constraints

- No send feature, no auto-send, no schedule that sends. Stage 10 stays a manual step.
- The worker never uses `service_role` and never connects as the database owner.
- The worker's password is set by the owner by hand, outside git. Nothing in this plan creates a password or a Supabase project.
- `.env` files are not read by any tool during the build. The Python app already loads `.env` itself at run time; the owner runs it.
- No migration is applied to production under this plan. Production gets Phase 2 only through its own sign-off (see Gates).
- Temporary files go inside the project (`.tmp/`).

## Scope

In scope:

1. Store module that inserts one prospect per discovered business, status `new`.
2. A `search_jobs` row per run (`pending`, then `running`, then `done` or `failed`).
3. System activity rows only (`kind = 'system'`, `created_by` null).
4. A check against `lh_is_do_not_contact` before insert, so refused businesses are reported and not stored as live prospects.
5. Tests: unit tests in pytest for the mapping; integration tests against a real PostgreSQL 17 with the Phase 1 SQL applied.

Out of scope (later phases or never):

- Website check, scoring, AI personalisation, drafts (`draft_en`), approval queue, sending, follow-ups.
- Changing the Neon pipeline or its tables.
- Fuzzy name duplicate detection. The database does not do it (see Open questions).
- Admin UI and API routes for prospects.

## Field mapping (Python `RawBusiness` and `Lead` to `prospects`)

| Python                                     | Supabase `prospects`                      | Note                                                                                                                                                     |
| ------------------------------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `business_name`                            | `business_name`                           | Stored as shown. Normalised name stays in Python only.                                                                                                   |
| `category`                                 | `category`                                |                                                                                                                                                          |
| `city`                                     | `city`                                    | Also `search_jobs.city`.                                                                                                                                 |
| `address`                                  | `address`                                 | Python already normalises the address; keep the stored text as the database receives it.                                                                 |
| `phone`                                    | `phone`                                   | Python keeps the last 10 digits. The database rejects values with `/`, `,`, `;` or more than 13 digits. Such a listing is split by Python before insert. |
| `email`                                    | `email`                                   | Set only if the lead has one.                                                                                                                            |
| `website` (from `raw_data`, original text) | `website`                                 | Use the original site text, not the damaged `website_url`. The database removes invisible characters and gives no key to junk values.                    |
| `source_url`                               | `source_url`                              |                                                                                                                                                          |
| `lead_id` (deterministic)                  | `source_ref`, with `source` = `'serpapi'` | Unique per `(source, source_ref)`. Re-running discovery must not insert the same business twice.                                                         |
| `rating`, review count                     | `enrichment` (jsonb)                      | Kept as data; not used for matching.                                                                                                                     |
| status `DISCOVERED`                        | `status` = `new`                          | The worker cannot set any other status on insert. The guard may return `duplicate` or `do_not_contact`.                                                  |

## Gates

Each gate needs the owner's explicit yes before the next one starts.

**Gate 0: this plan.** Owner reads and approves. Then the Neon copy question is answered (below).

**Gate 1: database side tests (PGlite and PostgreSQL 17).** The existing Phase 1 suite must stay green. Add any worker-specific tests the store module needs before Python code is written (the grant and policy tests already exist in `worker_role.test.mjs`).

**Gate 2: Python code.** Store module, mapping, CLI switch (for example `--store supabase`, default off so the current Neon pipeline is unchanged). Pytest unit tests for the mapping. Integration test against a local PostgreSQL 17 with Phase 1 applied.

**Gate 3: `lead-hunter-test` (new, empty Supabase project).** Only after a separate "haan". Apply `supabase/migrations/` in order, then the Phase 1 files as in the Phase 1 runbook Gate 3. Owner sets the worker password. Run the worker end to end on the test project with a small `--max` value.

**Gate 4: production.** Only after a separate "haan" for Phase 2 and a backup point. Phase 2 adds no SQL, so production only needs the Python change and the worker password. Check the worker role and the share links again after any grant change.

**Neon copy (separate approval, not part of Gates 1-4).** Copies the Neon refused list into Supabase `do_not_contact`. See below.

## Neon copy: what is known

From `database.py` (read only, no database command was run):

- Table `suppressions` on Neon, five fields: `value_type`, `value`, `lead_id`, `reason`, `created_at`. Primary key `(value_type, value)`.
- `value_type` can be `lead`, `phone`, `email` or `domain`.
- Supabase `do_not_contact` accepts only `phone`, `email` and `domain`, with check constraints on the value format. Rows of type `lead` cannot be copied, because a Neon lead id means nothing in Supabase. The Supabase table records `source_prospect_id` instead, and that is not a Neon id.
- Values that fail a check (for example a domain that the SQL rules call junk) are reported and skipped, not forced in.
- Counts per `value_type`: **not known yet.** They need one read-only count on Neon, which this plan does not run. The owner can run `select value_type, count(*) from suppressions group by 1;` on Neon, or approve a read-only count later.

Before any row is copied, the owner must see the counts and the list of fields, and say yes.

## Open questions

1. Neon refused list: the counts per `value_type` (owner runs the count, or approves a read-only count).
2. Fuzzy name duplicates: the Python dedup matches similar names in the same city (threshold 0.85). The SQL matches phone, email and domain only. Should the worker keep the fuzzy check in Python before insert, or is that dropped for Supabase?
3. Stable id: is `lead_id` the right `source_ref`, or should the Google Maps place id be used when SerpAPI gives one?
4. Connection: which environment variable holds the worker's Supabase URL (not the owner's database URL), and does the owner want the session pooler host used for the worker?
5. Refused businesses found by the worker: stored as `do_not_contact` rows (visible in Supabase) or only reported in the terminal?

## Test plan (outline)

- Mapping: each field of the table above, a phone with a slash is split, a missing website gives no `website`.
- Re-run: the same discovery twice gives one prospect (`source`, `source_ref`).
- Refused: a business whose phone is on `do_not_contact` is stored as `do_not_contact` by the guard and reported.
- Worker limits: the worker cannot write `status` other than `new` on insert, cannot touch `do_not_contact`, cannot read `user_roles`.
- Failure: a discovery error marks the `search_jobs` row `failed` with the message; no partial prospects are left without a job.

## Risks

- Two refused lists (Neon and Supabase) until the copy is done. Until then a refused business can be blocked in one and not the other. The Neon copy is therefore part of the first production release, not optional.
- Python's fuzzy duplicate check has no equivalent in SQL (open question 2).
- The worker password, once set, is a secret. It must not go into git, chat or logs.
