# Staging test plan and remaining-risk review (November 2026)

Nothing here is deployed. Use a Supabase **branch/staging project**, a Vercel **preview** deployment and
Razorpay **test mode** keys. Use fake customers with `@test.invalid` / your own inbox addresses only.

Evidence labels: **PROVEN-LOCAL** = reproduced in the local Postgres emulation (`tests/rls/README.md`;
an emulation, so it proves SQL and policy logic, not live settings). **CODE** = read in the repo.
**LIVE?** = must be checked on staging/live.

---

## 1. Who can access what (from migrations; live state is LIVE?)

Tables: leads, clients, proposals, invoices, projects, bank_accounts, reviews, sent_emails.

| Actor | Today (base migrations) | After 20261121 (roles/FCM) | After proposed staff-only RLS |
|---|---|---|---|
| **anon** (public anon key) | INSERT any lead, client, review (reviews may set `status='approved'`). READ all reviews incl. pending and reviewer emails. READ all `fcm_tokens`. CALL `list_users_with_roles` (lists staff emails/roles). Invoice/proposal JSON incl. client contact + bank account number via share-token RPC (by design). **PROVEN-LOCAL** | roles/FCM closed. Rest unchanged. | Nothing, except the two share-token RPCs. |
| **signed-in, no `user_roles` row** (any account that can sign up) | Full read/insert/update/delete on all 8 tables, bank accounts, email attachments. **PROVEN-LOCAL** | unchanged | Nothing. Sees only themselves in `list_users_with_roles`. |
| **speaker** | Same full write as above via REST (the app only hides buttons). **PROVEN-LOCAL** | unchanged | Read only. |
| **admin** | Full CRUD | unchanged | Full CRUD. Cannot change roles. |
| **superadmin** | Full + role RPC | unchanged | Full. Roles via service role / `set_user_role`. |
| **service role** | Bypasses RLS (admin role changes, share links, webhook, cron, notifications, decisions, checklists) | same | same |

Notes:
- `notifications`, `decisions`, `client_checklists`: RLS on, no policies: service role only. Good.
- Share links: `share_token` is `randomUUID()` (122-bit) **CODE**. No expiry; revoke by nulling the token.
- `app-releases` storage bucket is public by design (updater).
- **Contradiction to check (LIVE?)**: the public contact form does `insert(...).select("id").single()` as anon
  (`src/lib/actions.ts:28`). With only an anon INSERT policy PostgREST should refuse the `RETURNING`.
  Either the live DB has extra policies (drift) or the form errors. Run `supabase/verify/01_live_state_readonly.sql` query 1.
- No lead-form rate limit exists in code (`isRateLimited` only covers `sent_emails`). Add a Vercel WAF/Cloudflare rule.

### Proposed least privilege
Draft: `supabase/proposed/20261122000001_staff_only_rls.sql` (rollback `supabase/verify/rollback_20261122000001.sql`).
Verified in emulation: anon denied on all tables; no-role user sees 0 rows; speaker read-only; admin/superadmin full;
the lock-out guard aborts if no superadmin row exists. Also revokes anon on `list_users_with_roles`, `set_user_role`,
`decision_accuracy`.

**Required code change BEFORE that SQL** (not yet written): in `src/lib/actions.ts` switch the public
`createLead`, `createReview` and `getApprovedReviews` to `createServiceClient()` (server-only, input already validated),
and make `getApprovedReviews` select explicit non-email columns. Without it the website form and testimonials break.
This change works under both old and new RLS, so it can ship first.

Open decision: `can_view_all_data=false` users lose read access under the draft (app already honoured it).

---

## 2. Does admin-only `create-order` break customer payment?

**No working customer flow exists to break (CODE + git history).**
- The customer UPI button in invoice emails and PDFs links to `/preview/invoice/<id>?token=…&rp=1`
  (`src/emails/invoice-email.tsx:229`, `src/lib/pdf/InvoicePDF.tsx:566`).
- The current preview page ignores `rp` and has no Razorpay script or button. The checkout code was removed
  in commit `98e16aa` ("light theme for invoice & proposal previews"). `RazorpayCheckout.tsx` is unused.
- Old create-order was public and nothing public called it. The only real caller is the mobile app
  (admin logged in), which still works (sends `receipt`; the server now ignores its amount/currency).
- Side effect to test: a **speaker** gets 403 on Pay now (needs `write`).

**Safe design if you want customers to pay online again** (proposal, not implemented):
1. `create-order` also accepts `{ invoice_id, token }` with no login. Server looks up the invoice with
   `id` + `share_token` (service client), takes amount/currency/receipt from the DB, rejects paid/cancelled/non-INR,
   and stamps `notes.invoice_id` on the Razorpay order. A caller can never choose an amount or another invoice.
2. Preview page, only when the token is valid, invoice is unpaid INR and Razorpay is configured: load
   `checkout.js`, show the UPI button, open it on `rp=1`. On success call `verify-payment` (signature) then reload.
3. The webhook stays the source of truth (already amount/currency checked, idempotent).
4. Abuse control: each click makes an unpaid Razorpay order (harmless, expires). Add a WAF/rate rule on
   `/api/razorpay/create-order`; optionally store `razorpay_order_id` on the invoice to reuse the open order.
5. Tests: wrong token 404; valid token for a different invoice id 404; client-sent amount ignored;
   paid invoice 409; USD invoice rejected; speaker/admin paths unchanged.

---

## 3. Razorpay test-mode checklist

Setup: staging env with test `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
`SUPABASE_SERVICE_ROLE_KEY`; test webhook in the Razorpay dashboard pointing at the preview URL
(`/api/webhooks/razorpay`, event `payment.captured`). Test client email = an inbox you own.
Create INR invoices: INV-T1 (₹500), INV-T2 (₹500) etc. Test UPI `success@razorpay`, failure `failure@razorpay`.

| # | Case | Steps | Expected |
|---|---|---|---|
| 1 | Success | Mobile (or admin API) Pay now for INV-T1, pay with `success@razorpay` | Invoice `paid` once, 1 email, 1 notification; `verify-payment` returns `settled:true` |
| 2 | Replay | Dashboard > Webhooks > resend the event 3 times | No new email/notification; response 200; no state change |
| 3 | Race | Fire webhook and `verify-payment` at the same time | Exactly one email and one notification |
| 4 | Wrong amount | Create an order directly with Razorpay API: ₹1, `receipt=INV-T2`, no notes; pay it | INV-T2 stays unpaid; log `[RAZORPAY_REVIEW] … reason=amount_mismatch`; webhook returns 200 |
| 5 | Currency mismatch | Order in another currency for an INR invoice (or change invoice currency after order) | Stays unpaid; `currency_mismatch` |
| 6 | Total edited after order | Create order, edit invoice total, pay | Stays unpaid; `amount_mismatch` |
| 7 | Older order | Order with `receipt=INV-T3`, correct amount, no `notes` | Settles through the receipt fallback |
| 8 | Ambiguous receipt | Two invoices with the same number, pay a receipt order | Stays unpaid; `ambiguous invoice reference` |
| 9 | Cancelled invoice | Cancel after creating order, then pay | Stays unpaid; `invoice_cancelled` |
| 10 | Authorized only | If auto-capture is off: pay, do not capture | `verify-payment` `success:true, settled:false`; capture later, webhook settles |
| 11 | Manual payment | Mark an invoice paid in admin, then replay a Razorpay event for it | `already_paid`, no second email |
| 12 | Manual after online | Mark paid in admin on an invoice Razorpay already paid | **Check for a duplicate email:** `markInvoiceAsPaid` has no already-paid guard (CODE) |
| 13 | Bank / Wise / PayPal | Mark non-Razorpay invoices paid | Unaffected. Audit script shows `NO_RAZORPAY` |
| 14 | Invalid requests | Bad/missing webhook signature 401; bad payment signature 400; missing fields 400; create-order without login 401; speaker 403; paid invoice 409; unknown invoice 404 | As listed |
| 15 | Retry | Stop the DB (or break the service key) and send a captured event | 500, Razorpay retries, then settles when restored |

### Monitoring payment reviews
- A mismatch returns HTTP 200 (retrying cannot fix it), so Razorpay will **not** flag it. The only signal is the log line
  `[RAZORPAY_REVIEW] order=… invoice=… reason=…` (ids only, no customer data).
- Now: Vercel > Project > Logs, filter text `RAZORPAY_REVIEW`; check after every test and daily in the first month.
  Also watch Razorpay Dashboard > Webhooks for failed deliveries (those are the 500/retry cases).
- Weekly: run `scripts/audit-paid-invoices.mjs --since <date>` (read-only) and compare Razorpay settlements to paid invoices.
- Recommended small addition (not done): add a `payment_review` type to the notifications check constraint and call
  `createNotification` from `review()` so it reaches your phone.

---

## 4. Mobile compatibility checklist (current shipped app)

What the app does (CODE): signs in with Supabase directly; reads its own `user_roles` row; calls RPCs
`list_users_with_roles`, `set_user_role`; reads/writes `fcm_tokens` directly (upsert on `token`, delete on sign-out);
calls `/api/admin/*` and `/api/razorpay/*` with a Bearer token.

| # | Check | Expected |
|---|---|---|
| 1 | Login as superadmin, admin, speaker | Role shown correctly (own-row read still works) |
| 2 | Users screen as superadmin | List loads; role change works through `set_user_role` |
| 3 | Users screen as admin / speaker | No role change possible; with the proposed SQL the list shows only role holders |
| 4 | Fresh install, allow notifications | One `fcm_tokens` row for that user |
| 5 | Sign out | Own token row deleted |
| 6 | **Account switching, clean:** A signs out, B signs in on same device | B owns the token |
| 7 | **Account switching, unclean:** kill app or lose network so A's row stays; B signs in | **Proven-local:** without the new trigger B's upsert fails (RLS) and B gets no pushes. With `fcm_tokens_claim` trigger B takes the token. Re-test on staging. |
| 8 | Token refresh while logged in | Row updated, no error |
| 9 | Push for new lead / payment | Delivered to registered devices only; deleted tokens pruned |
| 10 | Leads, clients, invoices, projects lists + edits as admin | Work. As speaker: edits refused (403 / 0 rows) |
| 11 | Pay now (admin, INR invoice) | Order created, pay, invoice paid. Speaker: error shown |
| 12 | Anonymous REST probe with the anon key | Nothing readable (see section 1) |
| 13 | Old and new app versions both pass 1 to 12 | Shorebird patches mean several versions are live |

### Deployment order, checked against dependencies
1. **Prereqs (no deploy):** `CRON_SECRET` in Vercel equals the worker secret; `SUPABASE_SERVICE_ROLE_KEY`,
   `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_KEY_SECRET` present in Vercel Production (the new payment path needs the
   service key; a missing webhook secret rejects every webhook). Take a backup: `supabase db dump` and save query 1
   output from `01_live_state_readonly.sql` (plan-level PITR: unknown).
2. Staging: apply migration `20261121…` and run `02_rls_behavior_test.sql`; deploy preview; run sections 3 and 4.
3. Production code deploy (includes the `/api/fcm` change, which must precede the migration because the old route
   relied on the loose policy), then apply `20261121…`.
4. Code change for lead/review service client, deploy, verify the public form and testimonials on production.
5. Only then apply the staff-only SQL (after confirming the owner has a `superadmin` row).
6. Worker: redeploy only if you want its new missing-secret error.

### Recovery options
- Code: redeploy the previous Vercel deployment (instant).
- `20261121`: `supabase/verify/rollback_20261121000001.sql` (restores insecure policies, drops trigger).
- Staff-only SQL: `supabase/verify/rollback_20261122000001.sql`.
- Locked out of admin: run the superadmin `insert` from the draft SQL step 0, or use the service role in the SQL editor.
- Payments wrongly left unpaid: find `[RAZORPAY_REVIEW]` rows, verify in Razorpay, then use the existing Mark as paid.

---

## 5. Public forms and reviews (implemented locally)

Files: `src/lib/public-forms.ts` (validation, limits), `src/lib/actions.ts` (`createLead`, `createReview`,
`getApprovedReviews`), `RequestModal.tsx` / `ReviewFormModal.tsx` (honeypot), `src/lib/notifications.ts`.

- **Service key stays server-side.** These server actions now use `createServiceClient()`. The anon role needs no table
  access, so the same code works before and after `supabase/proposed/20261122000001_staff_only_rls.sql`
  (proven for the SQL layer in `tests/rls`, service role passes in every stage).
- **Validation (zod):** length caps, email/phone format, control/zero-width characters stripped, line breaks removed from
  single-line fields, rating 1 to 5. Only whitelisted fields are used, so callers cannot inject `source`, `status`,
  `ai_*`, `is_verified`. `source` is always `website`; reviews are always `pending` and unverified.
- **Abuse:** hidden honeypot (silent success, nothing stored or sent); per-IP window (5 leads / 10 min, 3 reviews / hour,
  in memory per instance); DB limits that hold across instances: leads 3 per email per hour and 40 global per 10 min,
  reviews 1 per email per 24 h and 20 global per hour. Per-email limits also stop the auto-reply/thank-you mail being used
  to spam a third party. A failed count query fails open (logged) so a DB hiccup never blocks real enquiries.
- **Reviews out:** `getApprovedReviews` selects an explicit column list, then whitelists again (`toPublicReview`): no email,
  id, status. Max 100 rows.
- **Behaviour change to know:** the old AI auto-approve of reviews never worked (anon could not update). It is now opt-in:
  set `REVIEWS_AUTO_APPROVE=true` to enable; default keeps manual approval (the TODO about written client permission still applies).
- **Push fan-out:** `pushToAllDevices` now targets only users with a `user_roles` row (plus the hard-coded owner), because any
  signed-in account can register a token.

Config: `SUPABASE_SERVICE_ROLE_KEY` must exist in the Vercel environment (it is already needed elsewhere). No migration needed.
Recommended extra (not done): Cloudflare Turnstile on both forms, and a WAF rate rule on the Next.js server-action POSTs.

Staging checks: submit a lead (row appears, status `inquiry`, source `website`, notification + emails arrive); submit
4 leads with one email (4th refused); honeypot filled via devtools (success shown, no row); blank phone with email only
(accepted); oversize/invalid inputs (clear error); submit review (pending, not shown); approve in admin (shown on site, no
email in the page payload or network response); anon REST `select=email` on `reviews` (must fail after the SQL).

## 6. FCM token-claim trigger: abuse review

Trigger `fcm_tokens_claim` (in `20261121…`): before inserting a token for the caller, delete any other user's row with the
same token string. Tested in `tests/rls/harness.mjs` (all PASS in `harden` and `proposed`):

| Attack | Result |
|---|---|
| Insert `(victim_id, new token)` (spoof owner) | Rejected by RLS; nothing stored |
| Insert `(victim_id, victim's token)` | Rejected; victim's row survives (statement rolls back) |
| Delete or UPDATE another user's token | 0 rows affected |
| Read another user's tokens | 0 rows |
| Anonymous insert | Rejected |
| **Insert `(me, victim's token)` when I already know the string** | **Succeeds: victim's row is evicted.** |
| Non-staff account registers a token | Allowed today; blocked by proposed SQL. Push fan-out already ignores non-staff |

So no user can remove or claim a token **without knowing the token string**. Nobody can list tokens (own-row read only),
so the string is the proof of access to the device. Impact if one leaks: the owner silently loses pushes until the app
re-registers; the claimer gains nothing (pushes still go to the original device, and we send to staff only).
The function also now ignores calls where `user_id` is not the caller (defence in depth).

Safer options if you want to go further (not implemented):
1. Keep the token secret: never log it (currently not logged) and never expose it in API responses.
2. Server-mediated claim: new `/api/fcm` register path validates the token with an FCM `validate_only` send and writes an
   audit row (who claimed what, when); needs a mobile release to use it.
3. Audit trail: have the trigger insert `(token_hash, old_user, new_user, at)` into an events table to detect eviction abuse.

---

## 7. Staging-style run, results (local rig; not a real staging environment)

**What was available.** No staging Supabase exists: the only configured project is the one the mobile app uses (treated
as production and never contacted). No Docker/psql. Razorpay test credentials in `.env` were rejected with HTTP 401.
So the checks ran on a local rig: the real Next.js server + a mock of Supabase REST/Auth, Resend and Gemini
(`tests/rig/`), a simulated Razorpay API, and an in-process Postgres (`tests/rls/`) for policies.
Start: `node tests/rig/mock-server.mjs &`, `bash tests/rig/start.sh`, then `node tests/rig/run-checks.mjs`
and `node tests/rig/browser-checks.mjs`. A pass here proves our code and SQL, not live settings.

| Area | Result |
|---|---|
| Lead form (server action): valid, injection, validation, honeypot, per-IP, per-email, AI spam/hot, CRLF | PASS (13) |
| Lead form in a browser | **FAIL (pre-existing): the lead wizard cannot be opened.** `Navbar.tsx` mounts `RequestModal` but nothing ever sets `isOpen=true`; the site uses Cal.com. The server action is still publicly callable. |
| Email (mock Resend) | PASS: admin notification + auto-reply, hot alert, no email for AI spam, no header injection |
| AI scoring (mock Gemini) | PASS for stored score/category, spam suppression, hot alert. Real Gemini not run. |
| Reviews: validation, pending/unverified, self-approve blocked, 1/day, AI auto-publish off | PASS (8) |
| Review privacy (action response, DOM, scripts, network) | PASS: no email, id, status, or pending text anywhere |
| Review form in a real browser (Chromium) | PASS: submit, success state, second submit refused (visitor sees the generic "Something went wrong" text, a UX nit) |
| Razorpay routes (simulated API): auth matrix, server-side amount, replay, race, mismatches, cancelled, total edited, ambiguous, older orders, authorized-only, manual | PASS (25) |
| Razorpay hosted checkout / real test API | NOT RUN: credentials rejected (401). Fix the test keys, then run the section 3 checklist. |
| Role access (local Postgres): anon, signed-in no role, speaker, admin, superadmin, service role | PASS as designed: `harden` 12/12, `proposed` 14/14 assertions |
| Mobile account switching | DB behaviour PASS in `tests/rls` (clean switch, unclean switch with trigger, spoof, delete, read). **App itself NOT RUN**: an Android emulator is connected, but the app is hard-wired to the production backend and Flutter is not on PATH. |
| Rate-limit race, global exhaustion, fail-open | **FAIL x4 (real findings), see below** |

### Rate limits: findings and the smallest reliable fix

| Check | Observed |
|---|---|
| L7 race: 15 parallel leads, one email, limit 3 | 15 stored, 15 accepted, 30 emails sent |
| R7 race: 10 parallel reviews, one email, limit 1 | 10 stored |
| L9 fail-open: count query failing, 6 leads one email | 6 accepted, 12 emails |
| L8 global exhaustion: 40 junk leads, then a real customer | real customer refused ("Too many requests") for 10 minutes |

Causes: the limit is check-then-insert (not atomic); a failed count allows everything; the global cap rejects real
people while bots simply keep different emails and IPs. The per-IP limit is per-instance memory and trusts
`x-forwarded-for` (reliable on Vercel, spoofable elsewhere).

Smallest reliable protection (superseded: implemented in section 8 as `supabase/migrations/20261121000002_atomic_public_submissions.sql`, which locks per email and inserts in one transaction instead of a separate counter table):
1. **Atomic counter** `rate_limit_hit(scope, key, window, max)`: one `INSERT ... ON CONFLICT DO UPDATE`, service-role only,
   keys hashed. Replaces the count queries for the per-email limits.
2. **Never lose a lead; limit the side effects.** Always store the lead/review (pending for reviews). The global limit
   (and any limiter error) only skips the auto-reply, AI call and admin email, which are the abusable and costly parts.
   Failure mode becomes "fail-safe", not fail-open or fail-closed.
3. **Turnstile on both forms plus a WAF rate rule** (the only thing that really stops a bot network).
Wiring this into `actions.ts` is about 30 lines; not done yet. Staging verification: fire 20 parallel `curl`s at one email
against the real staging DB and expect exactly 3 stored; the local run only proves the SQL (a single in-process
connection cannot show real interleaving, which is guaranteed by `ON CONFLICT DO UPDATE` row locking).

---

## 8. Enquiry modal fix, atomic limits, Turnstile: results (local)

Details and the failure-mode decision table: [public-forms-failure-modes.md](public-forms-failure-modes.md).

| Check | Result |
|---|---|
| Visitors can open the enquiry modal (navbar, mobile menu, contact page) and submit it in a real browser | PASS (E1 to E7) |
| Rate-limited visitor sees the clear retry message, never the success screen, nothing extra stored | PASS (E6, B8) |
| 40 truly parallel connections on real PostgreSQL 18: exactly 3 leads / 1 review stored per email; old pattern leaks (6) | PASS (`tests/rls/atomic_submit.mjs`, 12 checks) |
| Same through the real server actions (mock DB, JS emulation of the function): 20 parallel -> 3 stored, 17 told | PASS (N1 to N7) |
| Limiter failure modes: function missing, DB down, DB and email down, count failing, Turnstile down | PASS (F1 to F3, N3, T4); unit tests `tests/submissions.test.mjs` |
| Flood: 40 junk then a real customer is still stored and told success; side effects gated; 300 ceiling gives an explicit error | PASS (N4, N5) |
| Turnstile: missing/invalid token refused, valid accepted, Cloudflare down keeps the enquiry; widget renders in a real browser with Cloudflare's dummy site key and a solved token is accepted | PASS (T1 to T5, E8, E9) |
| Everything from earlier rounds re-run (forms, reviews, privacy, Razorpay routes, roles/FCM) | PASS (0 FAIL) |
| Truly parallel requests against a real staging deployment | NOT RUN (no staging; the real-Postgres test is the closest) |
| Real Turnstile secret verification against Cloudflare (the rig mocks siteverify) | NOT RUN (needs your keys) |
| Cloudflare / Vercel rate rule | NOT RUN, prepared as text only (see the failure-modes doc) |
| Razorpay hosted checkout, mobile app on a device | NOT RUN (unchanged blockers) |

Note: the per-IP limiter is in memory, so start the dev server fresh before each browser run.
