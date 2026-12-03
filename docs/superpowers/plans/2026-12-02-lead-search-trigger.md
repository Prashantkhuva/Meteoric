# Lead search trigger: "Run search" from the admin funnel

> **Status: plan only.** No code, no migration, no commit, no push. Nothing here is built until the owner answers the open decisions in section 6 and approves each phase in order.

## 1. Goal

From the admin web, a staff user clicks **Run search** (city + business type). A Lead Hunter worker picks up that search job, calls SerpAPI within the cost controls, and stores the results as cold prospects. The results then show up in the Lead Hunter funnel page (`/admin/funnel`) as `new` rows. Outreach stays manual.

## 2. Architecture

- **Admin UI** inserts one `search_jobs` row with status `pending`. The insert is made with the staff user's session (RLS), and only the validated fields are sent: city, business type, max results, force-refresh flag. The web app never calls SerpAPI.
- **Worker** (Python, Lead Hunter repo) polls for `pending` jobs. It claims one job atomically (`update ... set status = 'running' where status = 'pending' ... returning`), so two workers cannot take the same job.
- Before any SerpAPI call the worker checks, in this order: (1) kill switch, (2) cache for the same key, (3) monthly budget, (4) daily limit. Only then does it call SerpAPI, page 1 only.
- Results go through the existing rules: the same mapping as `lh_mapping.py`, the Phase 1 guard (duplicates and do-not-contact), and the Gate 2 store (`lh_store.run_store`). Nothing is sent.
- **Job status** shown on the admin page: `pending`, `running`, `done`, `failed`, plus the count of new leads (`result_count`) and whether the result came from cache.

Connections: the worker uses `lh_worker_login` (member of `lead_hunter_worker`), never the owner's URL. The web app uses the staff session.

## 3. Cost controls (SerpAPI)

1. **Query cache.** Key = normalised city + business type + area (empty area = whole city). TTL 30 days. A cache hit creates a `done` job with `from_cache = true` and makes no SerpAPI call.
2. **Force refresh** is an option on the form, default **off**. Using it ignores the cache and is counted in the budget like any other call.
3. **Monthly budget counter** in the database (one row per month: calls used, limit, currency). At **80%** the admin page shows a warning. At **100%** the database refuses new SerpAPI jobs (not just the UI).
4. **One page per job.** A second page is fetched only when the owner asks for more results on that job, and that is a separate, counted action.
5. **Max results per job:** default **20**, hard maximum **50**, enforced in the database check constraint and in the worker.
6. **Manual trigger only.** No cron, no scheduler, no "refresh all".
7. **Raw response kept** in `search_jobs` (the SerpAPI JSON, truncated to a size limit), so the same search is never paid for twice. Retention rule: see Risks.
8. **Enrichment only for qualified leads.** Website check and scoring run only on rows that pass the qualification rule. Nothing else calls a paid API.

## 4. Security

- Worker DB user is `lh_worker_login` (member of `lead_hunter_worker`). Never the owner, never `service_role`.
- Staff insert policy on `search_jobs` allows only the validated columns (city, query, category, max_results, force_refresh) and only `status = 'pending'`. The current `search_jobs` grants are broader than this: `authenticated` can insert and update any column. Phase 2 narrows them.
- Status updates (`running`, `done`, `failed`, counts, raw response) are allowed to the worker role only. Staff can not change a job's status.
- **Kill switch:** one row in a settings table (`search_enabled`). When false, the worker stops claiming jobs and the admin button is disabled.
- **Daily limit:** maximum jobs per day, enforced in the database as well as in the worker.
- **Secrets** (SerpAPI key, worker DB URL) live only in the hosting platform's environment variables. Never in the repo, never in `.env` committed, never printed in logs.

## 5. Phases

**Phase 1 — Decisions.** Done. See section 6. No code.

**Phase 2 — Database (draft, then test project).**

- Draft in `supabase/proposed/lead-hunter/` (file 08, 09 …): new `search_jobs` columns (`max_results`, `force_refresh`, `from_cache`, `raw_response`, `new_leads`, `heartbeat_at`), the query cache table, the monthly budget table, the settings table (kill switch, daily limit), narrowed staff insert policy, worker-only update policy, check constraints (max 50, pending only on insert).
- Apply to the **test project only** (`vqpnosxwvlnnhkrlurri`), after the owner's approval. Checks: policies, grants, that staff cannot change status, that the budget refuses at 100%.
- Production: only after a separate owner approval, with the same checks.

**Phase 3 — Worker (Lead Hunter repo).**

- Poll loop with claim, timeout and heartbeat. A job whose heartbeat is older than the timeout is marked `failed` by the next worker run, never left `running` forever.
- Cache lookup, budget check, kill switch, daily limit, SerpAPI call (page 1), storing the raw response, then `run_store`.
- Tests with a **mock SerpAPI** only (no real calls in tests): cache hit makes no call; budget at 100% refuses; kill switch stops claims; two workers cannot claim the same job; timeout marks the job failed; max results is capped at 50.

**Phase 4 — Admin UI (Meteoric repo).**

- Form: city, business type, max results (1–50), force refresh (default off). Cache hit prompt: "Same search was done on <date>. Use saved results?" with an explicit choice.
- Budget bar: used / limit, warning at 80%, disabled at 100%.
- Recent jobs list with status, counts and cache flag. Read-only for the job rows.
- Role check: only the roles decided in section 6.

**Phase 5 — Hosting.** Owner decides Railway or the laptop (section 6). The worker needs the environment variables set there; nothing is copied into the repo.

**Phase 6 — Testing and rollout.**

- Test project: one search, max 3 results. Check the rows in the funnel, the job status, the budget count, and that a repeat search is a cache hit.
- Production: one manual first search, after owner approval, with the budget set low. Then normal use.

## 6. Decisions (decided by owner)

1. **SerpAPI plan: free tier, 250 searches per month.** Hard stop is set a little below 250 (exact value is set in Phase 2 config). The 80% warning and the 100% block apply to this cap.
2. **Worker host: Railway.** The worker runs on Railway, not on the laptop. Secrets live in Railway environment variables only.
3. **Who can run a search: `superadmin` and `admin`.**
4. **City input: worldwide autocomplete using Nominatim (OpenStreetMap).** Results are cached, because Nominatim usage rules require it.
5. **Business type: top 10 category suggestions, and free typing is also allowed.**
6. **No Apify. SerpAPI only.**
7. **Defaults:** max 20 results per search (hard max 50), query cache TTL 30 days, manual trigger only (no cron).

## 7. Risks

- **SerpAPI terms and Google Maps data use**: check the terms for storing and using the results (retention, caching, use for outreach). Store only what the terms allow.
- **Cache staleness**: a 30-day cache can show closed or changed businesses. Force refresh is the escape hatch; the admin sees the cache date.
- **Job stuck in `running`**: a worker that dies mid-job. Mitigated by the heartbeat timeout and the failed-job sweep (Phase 3).
- **Budget race**: two jobs started at the same time could both pass the 99% check. The budget check and the increment must be one atomic database step.
- **Raw responses contain personal contact details** of businesses. Keep them only as long as needed (proposal: delete raw response after 30 days, keep the prospects).

## 8. Verification

- **Phase 2:** SQL checks on the test project (policies, grants, check constraints, budget refusal at 100%, staff cannot update status). Each check written as a query with the expected result.
- **Phase 3:** all worker tests pass with the mock SerpAPI. A dry run with the kill switch on makes no SerpAPI call (verified by a mock counter).
- **Phase 4:** `npm test` and `next build` pass. Manual check on a test login: form validation, cache prompt, budget bar states.
- **Phase 5:** worker starts on the host, reads only its own environment variables, and claims no job while the kill switch is off.
- **Phase 6:** one real search on the test project (max 3), then on production (manual, after approval). Each step writes its result into the plan before the next step starts.

## 9. Status

- **08 search_jobs narrow migration** (`supabase/proposed/lead-hunter/08_search_jobs_narrow.sql`): applied on the test project (`lead-hunter-test`) and on production (`hlxjljckxthmtssqrzwo`). Post-check passed on both: `authenticated` has no table INSERT or UPDATE, column INSERT only on `query`, `city`, `category`, `campaign_id`, `lh staff update` is gone, and `lh staff insert` requires `requested_by = auth.uid()` and `status = 'pending'`.
- **Rollback** (`08_search_jobs_narrow_rollback.sql`): run once on the test project; the state went back to the original (authenticated INSERT and UPDATE true, `lh staff update` present). That run was not wrapped in a verification transaction. Forward was then applied again on the test project.
- **Worker tests f and g** (pending to running, running to done) pass through `lh_worker_login` with `SET ROLE lead_hunter_worker`, inside a transaction that was rolled back.
- **Phase 3 (worker code):** not started.
