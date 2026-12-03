# Lead search in the Flutter admin app (Phase 2 plan)

Written for: engineers on the Meteoric admin app (Flutter) and the web API (Next.js).
Status: plan only. No Dart code yet.

## Context

- Flutter app: `mobile/` (package `meteoric_admin`, version 0.23.1+33). Talks to the website API with `ApiClient` (`mobile/lib/core/api_client.dart`), Bearer token from `AuthService.accessToken`, base URL `AppConfig.apiBaseUrl`.
- Web API: `app/api/admin/lead-search/*` (Phase 1, merged on `feat/lead-search-mobile-api`, commit `5657867`).
- Search runs in the Railway worker, not in the app. The app only queues a `search_jobs` row (`status = pending`) and polls for the result.
- Monthly SerpAPI budget: 230 (display only in clients; the worker enforces it).
- Kill switch: `LEAD_SEARCH_API_ENABLED` on the server. Off = POST returns 503.

## Navigation

- Existing bottom bar (`features/home/home_shell.dart`): Dashboard, Leads, Proposals, Invoices, More.
- Recommended entry point: **More** (`features/more/more_screen.dart`), a new `_Item('Lead search', …)` in the existing `WORK` group, next to Clients and Bookings. Reason: no new bottom-bar slot; the Leads tab is already dense.
- Alternative (see open questions): a "Find leads" action inside the Leads tab.

## 1. Screens

1. **Run search** (`features/lead_search/run_search_screen.dart`)
   - City field: autocomplete from `GET /cities?q=`, after 2 letters, 200 ms debounce. Free text is still accepted.
   - Business type field: autocomplete from `GET /categories?q=`, same rules.
   - Budget bar: `used / 230` from `GET /usage`. Warning at 80% (amber), blocked at 230 (red, submit disabled).
   - Max results: integer 1–50, default 20.
   - Force refresh: switch, default off. Copy says it still counts toward the budget.
   - Submit: `POST /jobs`, then go to the job's row in Recent searches.
2. **Recent searches** (same screen, below the form, or its own tab page): latest 15 from `GET /jobs`. Shows category · city, status label, result count, "from cache", error text.
3. **Prospects list and detail** (`features/lead_search/prospects_screen.dart`, `prospect_detail_screen.dart`)
   - **Blocked:** the web API has no prospects routes. `app/api/admin/` has no prospects folder. Phase 2 needs a read-only `GET /api/admin/prospects` (list, filters by campaign/search job) and `GET /api/admin/prospects/[id]`, same role gate and RLS as the search routes. This is web work before the Flutter screens can be built.

## 2. Data layer

- Models (`lib/features/lead_search/models/`): `BudgetState` (used, limit, percent, level), `CitySuggestion` (label, name, region, country, countryCode), `SearchJob` (id, city, category, status, resultCount, fromCache, error, createdAt, finishedAt), `Prospect` (after the prospects API exists).
- Repository: `LeadSearchRepository` wraps `ApiClient` calls: `usage()`, `createJob(city, category, maxResults, forceRefresh)`, `jobs()`, `cities(q)`, `categories(q)`. Errors come back as `ApiException` with `status`, so screens can map 401/403/429/503 to messages.
- Debounce helper: 200 ms, same as the web. Cancel the in-flight request when the query changes.
- Polling: after a job is queued, poll `GET /jobs` every 10–15 s while any row in the list is `pending` or `running`. Stop when every row is `done` or `failed`. Stop when the screen is disposed or the app goes to background. No polling for old rows.

## 3. API contract (Phase 1 routes, already built)

| Route                                  | Method | Success                                      | Errors the app must handle                                                                                    |
| -------------------------------------- | ------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `/api/admin/lead-search/usage`         | GET    | 200 `{used, limit, percent, level}`          | 401 session expired, 403 not admin, 500                                                                       |
| `/api/admin/lead-search/jobs`          | GET    | 200 `{jobs: [...]}` (max 15)                 | 401, 403, 500                                                                                                 |
| `/api/admin/lead-search/jobs`          | POST   | 201 `{id, status}`                           | 400 invalid input (`error` text), 401, 403, 429 budget blocked, 503 kill switch off or budget unreadable, 500 |
| `/api/admin/lead-search/cities?q=`     | GET    | 200 `{suggestions: [...]}` (empty for q < 2) | 401, 403, 500                                                                                                 |
| `/api/admin/lead-search/categories?q=` | GET    | 200 `{suggestions: [...]}`                   | 401, 403, 500                                                                                                 |

UI mapping:

- 400: show `error` under the field.
- 401: existing session-expired flow (`ApiException.isAuthError`).
- 403: "Not permitted" (the More entry should be hidden for non-admin roles; see open questions).
- 429: blocked banner, submit disabled, same text as the web.
- 503 on POST: "Search creation is turned off right now." Keep the form, do not clear the input.
- Offline (`status 0`): existing offline view.

## 4. Tests

- Widget tests (`test/lead_search/`):
  - Autocomplete: no request under 2 letters; one request after 200 ms; tapping a suggestion sets the field to its label; free text submits unchanged.
  - Budget bar: ok, warning at 80%, blocked at 230 (submit button disabled).
  - POST 503 shows the kill-switch message and keeps the input.
  - Max results rejects 0 and 51 before any request.
- Unit test for the polling controller: fake clock, a job goes `pending → running → done`; polling stops at `done`; no further calls after dispose.
- Unit test for the repository: maps 400/429/503 bodies to the right message.
- Existing `api_client_test.dart` keeps passing.

## 5. Rollout

1. Test env (`lead-hunter-test` Supabase project, staging web deploy): `LEAD_SEARCH_API_ENABLED=true`. Run the full flow with a test admin account. Confirm the Phase 1 insert policy with the mobile token (not only the web session).
2. Prod web deploy with `LEAD_SEARCH_API_ENABLED` **unset** (kill switch on = writes off). Reads (usage, jobs, cities, categories) work.
3. Ship the Flutter build behind the More entry, internal testers first.
4. Turn `LEAD_SEARCH_API_ENABLED=true` on prod, watch job rows and worker logs for one day.
5. Rollback: set the env var back to unset. No app release needed.

## Open questions

1. **Prospects API:** Phase 2 needs a web read API for prospects before the Flutter list and detail screens can ship. Is that in scope for this phase, or should Prospects wait for Phase 3?
   **Decided:** Prospects API moves to Phase 3. Phase 2 ships search only.
2. **Entry point:** More → "Lead search" (recommended) or a button inside the Leads tab?
   **Decided:** More → Lead search, under the WORK group, next to Clients and Bookings.
3. **Role gating in the app:** should the More entry be hidden for `user` role, or shown and rejected with 403? The app currently shows admin-only entries by role; confirm the role source the app uses.
   **Decided:** Non-admin users do not see the More entry. The server role gate (403) stays as the real check.
4. **Kill switch in the app:** when the server returns 503, should the app also show a banner on the Run search screen before the user types, based on `GET /usage`? That needs a flag in the usage response. Recommendation: no, keep the usage response as is, and handle 503 on submit.
   **Decided:** Kill switch: handle 503 on submit only (keep the input, show the kill-switch message). No banner before typing; the usage response stays unchanged.
5. **Polling interval:** 10 s or 15 s? 10 s costs more reads per open screen; 15 s matches the worker's typical pickup time (to confirm).
   **Decided:** Polling interval is 15 s.
6. **Shorebird:** the app uses `shorebird_code_push`. Are Dart-only changes in this plan OK to push as patches, or does the release need a full store build?
   **Decided:** Shorebird: Dart-only changes ship as patches. Any native change needs a full store build.
7. **Budget unreadable (503 from POST):** the web fails closed. Confirm that is the behaviour the team wants for mobile too.
   **Decided:** Budget unreadable (503 from POST) fails closed on mobile too, same as the web.

## Decisions

1. Prospects API is Phase 3. Phase 2 covers search only.
2. Entry point: More → Lead search, under the WORK group.
3. Non-admin users do not see the entry. The server role gate stays.
4. Kill switch: 503 handled on submit. No banner.
5. Polling every 15 s.
6. Shorebird: Dart-only patches are OK. Native changes need a store build.
7. Budget unreadable (503) fails closed on mobile too.
