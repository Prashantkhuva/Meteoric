# Lead Hunter Phase 2: Python worker writes to Supabase prospects

> **Status: draft, updated with the owner's answers.** Docs only. No code, no database command, no `.env` read, no push. Nothing here is built until the owner approves this plan and the gates below are passed in order.

**Goal:** Let the existing Lead Hunter Python code find businesses with SerpAPI and store them as cold prospects in the Supabase tables created in Phase 1. The worker connects through a login role that is a member of the least-privilege role `lead_hunter_worker`. Refused businesses are blocked by the database, not by Python.

**Architecture:** Discovery stays in Python (`discovery/serpapi_search.py`). A new store module writes each result to Supabase through the worker login. The guard trigger from Phase 1 (`03_do_not_contact.sql`) decides `new`, `duplicate` or `do_not_contact`. Python does not copy the SQL normalisation rules; the database is the final judge. Sending stays manual, as in stage 10 of `main.py` today.

**Tech stack:** Python 3 with `psycopg2` (already in `requirements.txt`), PostgreSQL 17 (Supabase), Supabase session pooler. Tests: the existing `tests/rls/lead_hunter/` PGlite suite for the database side, and pytest for the Python side.

**Spec:** `docs/lead-hunter-phase-1-runbook.md` (Phase 2 section and the eight SQL-versus-Python differences), `docs/superpowers/plans/2026-11-29-lead-hunter-phase-1-database.md`, and the Phase 1 SQL in `supabase/proposed/lead-hunter/`.

## Decisions

| #   | Question                                                 | Decision                                                                                                                                                                                                                                                                                                                                                            |
| --- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Where does the worker write?                             | Supabase `prospects`. The Neon pipeline (`leads`, `approvals`, `followups`) keeps running as it does now.                                                                                                                                                                                                                                                           |
| 2   | What happens to the Neon refused list?                   | DROPPED. Neon copy step removed from Phase 2: no real refused list was found, and the Neon data was test or old and is deleted. Supabase `do_not_contact` starts empty; the 6 `previously_contacted` legacy rows are untouched. A real list, if found, is imported only with separate approval.                                                                     |
| 3   | How are the eight SQL-versus-Python differences handled? | The database is the final judge. `processing/normalize.py` and `processing/deduplicate.py` keep their current behaviour.                                                                                                                                                                                                                                            |
| 4   | Which stages move to the worker?                         | Discovery, normalisation of the stored fields, and insert. Website check, scoring, AI drafts and the approval queue stay where they are.                                                                                                                                                                                                                            |
| 5   | How does it run?                                         | Manually from the terminal, as `python main.py` runs today. No scheduler.                                                                                                                                                                                                                                                                                           |
| 6   | Fuzzy name duplicates (Python, threshold 0.85)           | Stays in Python and only **reports**. It never blocks automatically. The terminal shows the match; the owner decides.                                                                                                                                                                                                                                               |
| 7   | `source_ref`                                             | Google Maps place id when SerpAPI gives one. Otherwise a fixed hash of normalised name, city and 10-digit phone. Not `lead_id`.                                                                                                                                                                                                                                     |
| 8   | Worker connection                                        | A separate environment variable `LEAD_HUNTER_DB_URL`, never the owner's database URL. Supabase session pooler host, not the transaction pooler.                                                                                                                                                                                                                     |
| 9   | Refused business found by the worker                     | Stored as a `prospects` row with status `do_not_contact`, and reported in the terminal.                                                                                                                                                                                                                                                                             |
| 10  | Worker login role                                        | A new login role `lh_worker_login` that is a member of `lead_hunter_worker`. The owner sets its password by hand, outside git. Needs its own proposed SQL file (see Gate 1).                                                                                                                                                                                        |
| 11  | How the worker gets its grants                           | The worker connects as `lh_worker_login` and runs `SET ROLE lead_hunter_worker`. From then on `current_user` is `lead_hunter_worker` (file 04 grants and RLS apply), and `session_user` stays `lh_worker_login`. `lh_is_do_not_contact()` checks `session_user`, so it passes for this login only. Without `SET ROLE` the login has no table or function privilege. |

Connection in short: the worker connects as `lh_worker_login` through the Supabase session pooler, using the env var `LEAD_HUNTER_DB_URL`, then runs `SET ROLE lead_hunter_worker`. `session_user` must stay `lh_worker_login`, because `lh_is_do_not_contact()` depends on it. The owner's database URL is never used by the worker.

## Global constraints

- No send feature, no auto-send, no schedule that sends. Stage 10 stays a manual step.
- The worker never uses `service_role` and never connects as the database owner or with the owner's database URL.
- Passwords (`lh_worker_login` and any other) are set by the owner by hand, outside git. Nothing in this plan creates a password or a Supabase project.
- `.env` files are not read by any tool during the build. The Python app already loads `.env` itself at run time; the owner runs it.
- No migration is applied to production under this plan. Production gets Phase 2 only through its own sign-off (see Gates).
- Temporary files go inside the project (`.tmp/`).

## Scope

In scope:

1. Store module that inserts one prospect per discovered business, status `new`. A business the guard blocks is stored with status `do_not_contact` and reported.
2. A `search_jobs` row per run (`pending`, then `running`, then `done` or `failed`).
3. System activity rows only (`kind = 'system'`, `created_by` null).
4. Terminal report for every refused business and for every fuzzy-name match (report only).
5. Login role `lh_worker_login` (new proposed SQL file, not applied before Gate 3).
6. Tests: unit tests in pytest for the mapping; integration tests against a real PostgreSQL 17 with the Phase 1 SQL applied.

Out of scope (later phases or never):

- Website check, scoring, AI personalisation, drafts (`draft_en`), approval queue, sending, follow-ups.
- Changing the Neon pipeline or its tables.
- Automatic fuzzy-name blocking. The database does not do fuzzy matching.
- Admin UI and API routes for prospects.

## Field mapping (Python `RawBusiness` and `Lead` to `prospects`)

| Python                                      | Supabase `prospects`                      | Note                                                                                                                                                                           |
| ------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `business_name`                             | `business_name`                           | Stored as shown. Normalised name stays in Python only.                                                                                                                         |
| `category`                                  | `category`                                |                                                                                                                                                                                |
| `city`                                      | `city`                                    | Also `search_jobs.city`.                                                                                                                                                       |
| `address`                                   | `address`                                 | Python already normalises the address; keep the stored text as the database receives it.                                                                                       |
| `phone`                                     | `phone`                                   | Python keeps the last 10 digits. The database rejects values with `/`, `,`, `;` or more than 13 digits. Such a listing is split by Python before insert.                       |
| `email`                                     | `email`                                   | Set only if the lead has one.                                                                                                                                                  |
| `website` (from `raw_data`, original text)  | `website`                                 | Use the original site text, not the damaged `website_url`. The database removes invisible characters and gives no key to junk values.                                          |
| `source_url`                                | `source_url`                              |                                                                                                                                                                                |
| Google Maps place id, else hash (see below) | `source_ref`, with `source` = `'serpapi'` | Unique per `(source, source_ref)`. Re-running discovery must not insert the same business twice. Hash = SHA-256 of normalised name, city and 10-digit phone, joined with `\|`. |
| `rating`, review count                      | `enrichment` (jsonb)                      | Kept as data; not used for matching.                                                                                                                                           |
| status `DISCOVERED`                         | `status` = `new`                          | The worker cannot set any other status on insert. The guard may return `duplicate` or `do_not_contact`.                                                                        |

## Gate 2 decisions

1. `--store supabase` saves to Supabase only, never to Neon. Default: Supabase only.
2. SerpAPI's `place_id` is added to `RawBusiness` (a small change in the discovery module), so `source_ref` is built from the place id when SerpAPI gives one.
3. When a phone listing is split, each prospect gets a suffix taken from its phone (a short hash of the phone digits), not from its order in the list. Two listings of the same place id therefore never collide, and the suffix stays the same on every run.

## Gates

Each gate needs the owner's explicit yes before the next one starts.

**Gate 0: this plan.** Owner reads and approves. ~~Then the Neon copy is approved or not, separately (see below).~~ DROPPED: no Neon copy in Phase 2.

**Gate 1: database side (PGlite and PostgreSQL 17).**

- The existing Phase 1 suite must stay green.
- New proposed file `supabase/proposed/lead-hunter/06_worker_login_role.sql`: creates `lh_worker_login` (login, no superuser, no bypass of RLS, no password in the file) and `grant lead_hunter_worker to lh_worker_login`. Not copied to `supabase/migrations/` at this gate.
- Tests for `06` on PostgreSQL 17: the login role is a member of `lead_hunter_worker` and has no other membership; it has no privilege that `lead_hunter_worker` lacks; `pg_has_role(session_user, 'lead_hunter_worker', 'member')` is true when connected as `lh_worker_login`.
- Add any other worker-specific tests the store module needs before Python code is written (the grant and policy tests already exist in `worker_role.test.mjs`).

**Gate 2: Python code.** Store module, mapping, CLI switch (for example `--store supabase`, default off so the current Neon pipeline is unchanged). Reads `LEAD_HUNTER_DB_URL`. Pytest unit tests for the mapping. Integration test against a local PostgreSQL 17 with Phase 1 and `06` applied.

**Gate 3: `lead-hunter-test` (new, empty Supabase project).** Only after a separate "haan". Apply `supabase/migrations/` in order, then the Phase 1 files as in the Phase 1 runbook Gate 3, then `06`. Owner sets the `lh_worker_login` password. Then:

- Connect through the **session pooler** as `lh_worker_login`, then run `SET ROLE lead_hunter_worker`. Check that `session_user` is `lh_worker_login` and `current_user` is `lead_hunter_worker`, and that `lh_is_do_not_contact(...)` works in that session. The check reads `session_user`, so the login name must be the one that is a member.
- Check that the worker sees only what file 04 allows (for example it cannot read `do_not_contact`) on the real pooler connection, not only in PGlite.
- Run the worker end to end on the test project with a small `--max` value.

**Gate 4: production.** Only after a separate "haan" for Phase 2 and a backup point. Needs `06` copied to `supabase/migrations/` with a real timestamp and applied under its own approval, plus the Python change and the password. Check the worker role and the share links again after any grant change.

**Neon copy (separate approval, not part of Gates 1-4).** DROPPED: Phase 2 has no Neon copy. See the note at the start of the next section.

## Neon copy: what is known and what is checked first

DROPPED: Phase 2 mein Neon copy nahi hai. Ye section sirf history ke liye hai.

From `database.py` (read only, no database command was run):

- Table `suppressions` on Neon, five fields: `value_type`, `value`, `lead_id`, `reason`, `created_at`. Primary key `(value_type, value)`.
- `value_type` can be `lead`, `phone`, `email` or `domain`.
- Supabase `do_not_contact` accepts only `phone`, `email` and `domain`, with check constraints on the value format. Rows of type `lead` cannot be copied directly, because a Neon lead id means nothing in Supabase.
- Values that fail a check (for example a domain that the SQL rules call junk) are reported and skipped, not forced in.

Counts per `value_type`: **not known yet.** The owner runs this on Neon and sends the result:

```sql
select value_type, count(*) from suppressions group by 1;
```

Cross-check before any copy (planned, not run now): for each `lead` row, look at the Neon lead it names and check whether that lead's phone and email also appear as their own `phone` or `email` rows in `suppressions`. The result decides whether a `lead` row needs its phone and email copied from the Neon `leads` table, or whether the `phone` and `email` rows already cover it. This check reads Neon, so it needs its own approval.

Before any row is copied, the owner must see the counts, the cross-check result and the list of fields, and say yes.

## Resolved questions

1. Fuzzy duplicates: Python keeps the 0.85 name check and reports matches in the terminal. No automatic block. The owner decides.
2. `source_ref`: Google Maps place id first. If SerpAPI gives none, a fixed hash of normalised name, city and 10-digit phone.
3. Connection: `LEAD_HUNTER_DB_URL` (worker login, session pooler). The owner's database URL is never used by the worker.
4. Refused business: stored as a `do_not_contact` row and reported in the terminal.
5. Login role: `lh_worker_login`, member of `lead_hunter_worker`, password set by the owner outside git.

## Open questions

1. Neon refused list: RESOLVED: dropped, no refused list source found. (Earlier question: the counts per `value_type` and the cross-check result.)

## Test plan (outline)

- Mapping: each field of the table above; a phone with a slash is split; a missing website gives no `website`.
- `source_ref`: a place id is used when given; without one the hash is the same on every run for the same name, city and phone.
- Re-run: the same discovery twice gives one prospect (`source`, `source_ref`).
- Fuzzy: a similar name in the same city is reported and the row is still inserted as `new`; nothing is blocked automatically.
- Refused: a business whose phone is on `do_not_contact` is stored as `do_not_contact` by the guard and reported.
- Worker limits: the worker cannot write `status` other than `new` on insert (the guard may change it), cannot touch `do_not_contact`, cannot read `user_roles`.
- Login: connected as `lh_worker_login` and then `SET ROLE lead_hunter_worker`, `session_user` is the login, `current_user` is the worker role, and `lh_is_do_not_contact` works. Without `SET ROLE` the login has no table or function privilege.
- Failure: a discovery error marks the `search_jobs` row `failed` with the message; no partial prospects are left without a job.

## Risks

- Two refused lists (Neon and Supabase) until the copy is done. Until then a refused business can be blocked in one and not the other. DROPPED: Neon copy is not part of the first production release.
- Fuzzy matching lives only in Python, so a fuzzy duplicate is reported, not enforced by the database.
- Passwords (`lh_worker_login` and the rest) are secrets. They must not go into git, chat or logs.
- `06_worker_login_role.sql` is new SQL. It needs its own review and approval before it is copied anywhere.
