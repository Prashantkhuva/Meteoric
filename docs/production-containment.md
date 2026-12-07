# Production containment: plan and checklist

Status: **prepared and tested on staging only. Production not changed.**

## What is wrong (from the production audit you ran)
- Anonymous visitors could read leads, clients, reviews and FCM tokens, and call staff RPCs (exact list: from your audit output, redacted).
- Root cause: policies created without `TO` are stored as `public`, so they apply to anonymous visitors too.

## What the containment changes
Files, applied in this order:
1. `supabase/migrations/20261122000002_containment_public_access.sql`: removes anonymous/public read, update and delete policies on business tables, locks `user_roles` and `fcm_tokens` to signed-in own-row use, keeps only approved reviews visible to anonymous visitors, revokes anonymous use of the staff RPCs.
2. `supabase/migrations/20261122000003_containment_grants_fix.sql`: makes function permissions explicit (PUBLIC grant removed, signed-in users keep the RPCs) and makes the form grants explicit (anonymous insert on leads, clients, reviews; select on reviews).
3. `supabase/migrations/20261122000004_restore_authenticated_policies.sql`: restores signed-in staff policies that step 1 wrongly dropped. **Steps 1–3 must be applied together. Step 1 alone breaks the admin panel.**

## What each change affects (tested on staging)
| Flow | Result |
|---|---|
| Contact form (anonymous insert into leads) | Works. Tested on staging: 201. |
| Review form (anonymous insert into reviews) | Works. Tested on staging: 201, stored as pending. |
| Testimonials (approved reviews) | Works. Pending reviews are not visible to anonymous visitors (tested). Known limit: the current testimonial query still selects the reviewer email column for approved reviews, so that email is still returned. Fix needs a code change, see phase 2. |
| Admin panel (signed-in staff) | Kept. Local role test: admin, speaker and superadmin still read and write leads, clients, reviews and sent emails. |
| Mobile app login and role check | Kept. Own `user_roles` row is still readable by signed-in users. |
| Mobile users screen (role list, role change) | Kept for signed-in users. Anonymous calls are refused. |
| Mobile push token registration | Kept. Own-row policy for signed-in users. |
| Invoice and proposal share links | Unchanged (token RPCs still callable by anonymous visitors, as designed). |
| Razorpay webhook, cron, Notion endpoint | Unchanged. They use the service role, which bypasses these rules. |

## Staging test results
- Anonymous REST: leads, clients, user_roles, fcm_tokens → denied (401/42501). `list_users_with_roles` and `set_user_role` → denied. Pending review not visible. Contact and review inserts → 201.
- Signed-in roles (local role test): admin and superadmin keep full access as before.
- Not tested: a real signed-in admin session on staging (no staging admin account was created). Do this before production.

## Phase 2 (not in this containment; needs code deploy first)
- Testimonial query: select only `name, role, company, project, rating, content, created_at` (no `email`).
- Signed-in users are still "any account can sign in". Make staff-only using `public.is_staff()` from `supabase/proposed/20261122000001_staff_only_rls.sql`, after creating a `user_roles` row for every real staff member.

## Production steps (need your approval at each step)
1. **Backup check:** confirm point-in-time recovery is on, or take a backup. Write down the time.
2. **Approve** applying steps 1–3 to production.
3. **Apply:** paste each file, in order, into the production SQL Editor and run. Each file is wrapped in `begin; … commit;`. If one fails, stop: the transaction rolls back.
4. **Verify immediately:** re-run `supabase/verify/02_production_readonly_audit.sql` (read-only). Expect: no `public`/`anon` select, update or delete policy on leads, clients, proposals, invoices, projects, bank_accounts, sent_emails, fcm_tokens, user_roles; `user_roles` and `fcm_tokens` own-row only; anon can execute none of the staff RPCs.
5. **Admin check (you):** sign in to the admin panel, open Leads, Clients and Reviews. Expect data as before.
6. **Mobile check (you):** sign in, open the dashboard and the users screen, and register a test push (use your own phone).
7. **Public checks (you, no submissions):** the homepage and testimonials load. Do not submit forms.

## Rollback
- Applies only if a live flow breaks and cannot be fixed forward.
- Run `supabase/verify/rollback_20261122000002_containment.sql` in the production SQL Editor. It restores the previous public exposure, so it reopens the risk.
- Signed-in policies are kept, so admin access is not affected by the rollback.

## Reviewing access logs without exposing customer data
- Supabase dashboard → **Logs** → API logs (or Postgres logs). Filter by path, for example `/rest/v1/leads`, `/rest/v1/fcm_tokens`, `/rest/v1/user_roles`.
- Look only at **counts by status code** (200, 401, 403) and by hour. Do not export rows or open request bodies.
- Look for anonymous requests (no signed-in user) that returned 200 before containment. That tells you whether data was read by an outsider.
- Check how long your plan keeps logs before the window closes. If unsure, tell me the plan and I will tell you the retention.
- Vercel logs: filter by `/api/` path and status. Do not copy request bodies.
- If anonymous reads happened, record the counts and time window, then decide with me whether customers need to be informed.

## Other risks to close (not in this containment)
- **Preview of `meteoric` project** still has live Razorpay and Resend keys. Do not test forms or payments there.
- **Notion endpoint** is not yet on production. It needs the production key and a flag, separately approved.
- **Share links** (`share_token`) never expire, and each one returns full invoice or proposal data, including unmasked bank details. Known; not changed in the MCP hardening pass.
- The migration `supabase/migrations/20260916000001_create_fcm_tokens.sql` contains the policy "Service role can manage all FCM tokens" with `using (true)`; verified NOT present on production. The migration file is not changed.
