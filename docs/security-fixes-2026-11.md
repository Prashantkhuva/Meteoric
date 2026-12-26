# Security fixes, November 2026 (local only, not deployed)

## What changed

| Area | Files | Fix |
|---|---|---|
| Payments | `src/lib/razorpay-settle-rules.ts`, `src/lib/razorpay-settle.ts`, `app/api/webhooks/razorpay/route.ts`, `app/api/razorpay/verify-payment/route.ts`, `app/api/razorpay/create-order/route.ts`, `src/lib/razorpay.ts` | One shared settle path. Order, payment, invoice, amount and currency are re-fetched from Razorpay and the DB. A request body can no longer pick the invoice or the amount. |
| Roles / FCM RLS | `supabase/migrations/20261121000001_harden_user_roles_and_fcm_rls.sql`, `app/api/fcm/route.ts` | `user_roles`: read own row only. `fcm_tokens`: own rows only, anon removed. |
| Cron | `src/lib/cron-auth.ts`, `app/api/cron/*/route.ts`, `workers/follow-up-cron/index.js` | Missing `CRON_SECRET` now returns 503 instead of allowing everyone. |

## Tests

- `npm test`: unit tests for the payment rules and cron auth.
- `supabase/verify/02_rls_behavior_test.sql`: RLS behaviour test. **Local/branch DB only**, rolls back.
- `supabase/verify/01_live_state_readonly.sql`: read-only queries to compare the live DB with migrations.
- `node --env-file=.env.local scripts/audit-paid-invoices.mjs`: read-only audit of invoices already marked paid.

## Deployment order (do not skip the order)

1. Confirm `CRON_SECRET` exists in Vercel (Production) and equals the Cloudflare worker secret.
   If it is missing, reminders stop with 503 after deploy.
2. Run `01_live_state_readonly.sql` on live. Save the output.
3. Apply the migration to a Supabase **branch/staging** project. Run `02_rls_behavior_test.sql` there.
4. Deploy the web code to a Vercel **preview**. Test with Razorpay **test** keys:
   - create order for a test invoice, pay, check it flips to paid once;
   - replay the webhook (Razorpay dashboard "resend"): no second email, no second notification;
   - pay a wrong-amount order: invoice stays unpaid and logs `[RAZORPAY_REVIEW]`.
5. Test the mobile app (current release) against staging: login, role read, FCM register/logout, "Pay now".
6. Production: deploy code, then apply the migration, then redeploy worker only if you changed it.
7. Re-run `01_live_state_readonly.sql`; expect one policy each on `user_roles` and `fcm_tokens`.

## Rollback

- Code: redeploy the previous Vercel deployment.
- DB: run `supabase/verify/rollback_20261121000001.sql` (restores the insecure policies; outage recovery only).
- Worker: `wrangler rollback`.

## Known limits / not covered

- Other tables use `auth.role() = 'authenticated'`: any account that can sign in reads leads, clients and
  invoices. Confirm Supabase Auth sign-ups are disabled. Proposed follow-up: a staff-only policy.
- `check-overdue` runs from the `follow-up-cron` worker once a day (03:30 UTC). Redeploy the worker (`wrangler deploy`) for the schedule to take effect.
- Zero-decimal currencies (e.g. JPY) are not supported by the amount check.
- Payment ids are not stored on invoices; add `razorpay_payment_id` later for a full audit trail.
- `/api/razorpay/create-order` is now admin-only. The unused web `RazorpayCheckout` component would need a
  share-token path before customers can pay on the web.
