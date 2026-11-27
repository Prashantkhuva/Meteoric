# Public forms: limits, failure modes, Turnstile, rate rule

Applies to the enquiry (lead) modal and the review form (`src/lib/actions.ts`, `src/lib/submissions.ts`,
`src/lib/public-forms.ts`, `src/lib/turnstile.ts`). Local only, nothing deployed.

## What a visitor sees

| Situation | Result | Message |
|---|---|---|
| Stored | success screen | confirmation only after the server confirmed |
| 4th enquiry from one email within an hour | `success:false`, code `rate_limited` | "We have already received several enquiries from this email address. Please try again in about 25 minutes, or book a call instead. Your earlier messages are with us." |
| 2nd review from one email within a day | `rate_limited` | "We already received a review from this email address. Thank you! You can send another in about 20 hours." |
| Turnstile missing/invalid | `verification_failed` | "Please complete the verification check and try again." |
| Same IP too often (5 leads / 10 min, 3 reviews / hour, per server instance) | `rate_limited` | "Too many requests from your network..." |
| Hard volume ceiling (300 leads / 10 min, 200 reviews / hour) | `busy` | "...very high number of messages. Try again in a few minutes, or book a call." |
| Could not be stored anywhere | `failed` | "We could not save your enquiry just now. Please email contact@withmeteoric.com or book a call." |

The UI shows the success screen only when `result.success === true`. Honeypot hits return a fake success on purpose
(they are bots, nothing is stored or sent).

## The per-email limit is atomic

`supabase/migrations/20261121000002_atomic_public_submissions.sql` adds `submit_lead()` / `submit_review()`.
Each takes a per-key advisory lock, counts the last hour (lead: 3, key = email, or phone when no email) or day
(review: 1, key = email), and inserts only if under the limit, all in one transaction. Parallel requests for one email
are serialised, so exactly 3 (or 1) are stored. Refused calls store nothing and get `retry_after_seconds`.
Only the service role can call them. Tested with 40 truly parallel connections on real PostgreSQL
(`tests/rls/atomic_submit.mjs`); the old check-then-insert pattern let 6 through under the same load.

## If the limiter fails: decision table

Principle: **never lose an enquiry, never claim success for one that is not stored, and stop abuse by switching off
the expensive side effects (auto-reply, AI, admin email), not by dropping customers.**

| Failure | What happens | Why it is safe |
|---|---|---|
| `submit_lead` function missing (migration not applied yet) or API/DB error on that call | **Degraded path**: approximate per-email check (non-atomic), then plain insert. Enquiry stored. Admin gets one notification email. **No auto-reply to the unverified address, no AI.** Logged: `[forms] submit_lead unavailable, using degraded path` | Customer is kept; the abuse amplifier (mail to arbitrary addresses, AI cost) is off; the atomic limit is lost only for the window of the outage |
| Degraded insert also fails (database down) | The full enquiry is **emailed to the admin** ("ENQUIRY NOT SAVED"). The visitor gets success only if the email provider accepted it. Logged: `lead delivered by EMAIL FALLBACK` | Not lost, and honest: it is in the inbox, not the database |
| Database AND email down | `success:false`, code `failed`, message with the email address / book a call. Logged | Visitor knows it did not arrive and has another route |
| Volume count query fails | Treated as "unknown": enquiry **stored**, side effects skipped (quiet mode). Per-email limit is unaffected (it does not depend on this count) | Fail-safe, not fail-open and not fail-closed |
| Turnstile verification service unreachable | Enquiry **kept** in degraded mode (stored, admin notified, no auto-reply) | A Cloudflare outage must not stop customers |
| Turnstile says the token is invalid/missing | Rejected, visitor asked to retry | The check is working |
| `TURNSTILE_SECRET_KEY` not set | Check off (current behaviour). The in-memory IP limit and atomic per-email limit still apply | Lets the code ship before the keys exist |

Recovery: enquiries that arrived by the email fallback or in degraded mode are listed in the admin leads view (degraded)
or in the admin inbox (fallback). Search logs for `[forms]`.

## Global limits

Old behaviour: a global cap of 40 leads per 10 minutes **refused real customers**, so a bot could block everyone.
New behaviour (`FLOOD` in `public-forms.ts`):
- under 40 per 10 min: normal;
- 40 to 299: **still stored**, side effects skipped (no auto-reply, AI or admin email), so a flood cannot burn email
  reputation or AI budget and cannot lock customers out;
- 300 or more: explicit "busy" error (database protection only; nothing is reported as sent).
Reviews: 20 / 200 per hour. A real flood needs Turnstile and the rate rule below; the in-app limits are a backstop.

## Turnstile (prepared, off until keys are set)

1. Cloudflare dashboard > Turnstile > Add widget for `withmeteoric.com` (mode: Managed). Copy the site key and secret key.
2. Set in Vercel (Production and Preview): `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. Redeploy
   (the site key is inlined at build time).
3. The widget appears on the last step of the enquiry modal and in the review form. `proxy.js` CSP already allows
   `https://challenges.cloudflare.com` (script, frame, connect).
4. Test with Cloudflare's dummy keys: site `1x00000000000000000000AA` (always passes), secret
   `1x0000000000000000000000000000000AA`; `2x...` variants always fail.
5. Roll out in this order: set the secret and site key together (setting only the secret blocks everyone because no
   token is sent).

## Server-side rate rule (prepared, not applied)

Server actions are POSTs to the page URL with a `Next-Action` header, so match on that header, not a path.
Cloudflare (if the domain is proxied; unknown from the repo) rate limiting rule:

    Expression: (http.request.method eq "POST" and any(http.request.headers.names[*] eq "next-action"))
    Characteristic: IP    Action: Block (or Managed Challenge)
    Suggested: 10 requests per 10 minutes per IP (Free plans only allow a 10 second period: use 3 per 10 s)

Vercel Firewall equivalent: Project > Firewall > Add rule > "Rate limit": request method POST AND request header
`next-action` exists; per IP; 10 per 10 minutes; action Deny/Challenge. Pick the one that is actually in front of the
site. I did not change any live setting.

## Staging setup needed

- A Supabase staging project (or branch) with migrations applied, `SUPABASE_SERVICE_ROLE_KEY` for it, a Vercel preview
  pointing at it, Resend test key, Turnstile dummy keys.
- Verification there: apply `20261121000002`, run 30 truly parallel requests for one email
  (`xargs -P 30 curl ...` or k6) and expect exactly 3 rows; then drop the function in the staging DB and confirm the
  degraded path stores the enquiry and sends no auto-reply.
