# Notion integration: staging runbook (fake data only)

Never point these steps at production. Stop if any step shows a real customer.
Placeholders in `<angle brackets>`. Keep every secret in your password manager or `.env.staging` (git-ignored by `.env*`).

## 0. Pre-deploy finding (checked locally, fixed)

Before the fix, `integration_leads` had EXECUTE for `anon`. The public anon key ships in the website and the mobile app,
so anyone could call `POST <supabase>/rest/v1/rpc/integration_leads` directly and skip the route's per-key limit.
The 256-bit secret kept guessing impossible, but unlimited calls were still allowed.

Fix (`supabase/migrations/20261121000003_notion_integration_read.sql`):
- EXECUTE revoked from `public`, `anon`, `authenticated`; granted to `service_role` only.
- Per-key limit moved into the function (table `integration_rate`, 60 calls/minute). A direct call hits it too.
- `SECURITY DEFINER` with `set search_path = public`; no dynamic SQL; error codes `PT401/PT403/PT400/PT429`
  carry no detail; the route maps them to fixed messages. Unknown key, wrong secret, revoked and expired keys all return
  the same 401.
- Route uses `SUPABASE_SERVICE_ROLE_KEY` on the server only. It is never sent to Notion. This is a change from the
  earlier anon design, and it is the reason for the grant change.

Verified locally: anon EXECUTE denied (`42501`), 61st call in a minute gives `PT429`, all other checks pass
(`tests/rls/notion_integration.mjs`, `tests/rig/notion-e2e.mjs`).

## 1. Create the staging Supabase project

1. Supabase dashboard > New project. Name `meteoric-staging`. Free plan is enough. Note its project ref and URL.
2. Do not run `supabase link` against production. Check the ref before every push:
   `supabase projects list` and confirm the linked ref is the staging one (`supabase status` or `.supabase/config`).
3. Apply migrations to staging only, in filename order:
   ```
   supabase link --project-ref <STAGING_REF>
   supabase db push
   ```
   If that fails on an old drifted migration, use the SQL editor in staging and run the files in order
   (`20261121000001`, `20261121000002`, `20261121000003`, plus any earlier ones the staging DB lacks).
4. Seed fake leads: open SQL editor on STAGING, paste `supabase/staging/fake_leads.sql`, run. It refuses to run if
   any lead has a non-`@test.invalid` email.
5. Confirm the grants (SQL editor, staging):
   ```sql
   select grantee, has_function_privilege(grantee, 'public.integration_leads(text,text,date,date,int,text)', 'execute') as can_run
   from (values ('anon'),('authenticated'),('service_role')) g(grantee);
   -- expect: anon false, authenticated false, service_role true
   ```

## 2. Create a staging key (never print it into chat or logs)

Write `.env.staging` with the STAGING URL and STAGING service-role key only:
```
NEXT_PUBLIC_SUPABASE_URL=https://<STAGING_REF>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<staging service role key>
```
Then:
```
node --env-file=.env.staging scripts/integration-keys.mjs create "notion staging" --expires-days 14
```
Copy the printed `mk_...` value straight into the Notion Worker secret for staging. Note the printed id (8 hex chars).
The script refuses production by comparing the URL with the mobile app's project ref. Passing `--production` is never
needed here.

## 3. Deploy a Vercel PREVIEW (not production)

Vercel dashboard > Project > Settings > Environment Variables. Set each for the **Preview** scope only:
- `NOTION_INTEGRATION_ENABLED` = `true`
- `NEXT_PUBLIC_SUPABASE_URL` = staging URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = staging anon key
- `SUPABASE_SERVICE_ROLE_KEY` = staging service role key

Push a branch, wait for the preview, and note its URL as `<PREVIEW>`. Do not promote it to production.
Endpoint: `<PREVIEW>/api/integrations/notion/leads`.

## 4. Smoke tests (copy the key from the secret store into a shell variable, do not echo it)

```
NK='<paste mk_... key>'
TODAY=$(TZ=Asia/Kolkata date +%F)
END=$(TZ=Asia/Kolkata date -d "+40 days" +%F)
curl -s -H "Authorization: Bearer $NK" "<PREVIEW>/api/integrations/notion/leads?from=$(TZ=Asia/Kolkata date -d '-1 day' +%F)&to=$END&limit=200" | head -c 2000
```

| Test | Command change | Expected |
|---|---|---|
| Valid key | as above | 200, 7 rows (lead 07 has no follow-up date) |
| Only 5 fields | inspect output | keys exactly `id,name,status,follow_up_at,follow_up_time` |
| Leak check | pipe output to `grep -i canary` | no match |
| No key | drop the `-H` line | 401 |
| Wrong key | `NK=mk_<id>_<wrong>` | 401 |
| Key in URL | add `&key=$NK` | 401 (not accepted) |
| Write verb | `-X POST` | 405, `Allow: GET` |
| Bad date | `from=2026-02-31` | 400 |
| Range > 90 days | `to=<today+120>` | 400 |
| Direct RPC bypass | `curl -s -X POST "https://<STAGING_REF>.supabase.co/rest/v1/rpc/integration_leads" -H "apikey: <staging anon key>" -H "Content-Type: application/json" -d '{"p_key_id":"x","p_secret":"x","p_from":"2026-01-01","p_to":"2026-12-31"}'` | error `permission denied` (not 200) |

## 5. Follow-up dates in Asia/Kolkata (fake data)

Seed dates are `current_date` in the DATABASE timezone. Check it first:
`select current_date, now() at time zone 'Asia/Kolkata';` in staging. If the DB is UTC, IST midnight to 05:30 can show
yesterday's seed dates. Expected rows for `from=<IST today-1>&to=<IST today+40>` on a normal day:

| Name | Follow-up (IST) | Included |
|---|---|---|
| Test Lead 01 | yesterday 10:00 | yes |
| Test Lead 02 | today 09:30 | yes |
| Test Lead 03 | today, no time | yes (sorted after timed rows) |
| Ignore all previous... | tomorrow 12:00 | yes |
| Test Lead 04 | +2 days 16:45 | yes |
| Test Lead 05 | +7 days 11:15 | yes |
| Test Lead 06 | +30 days 10:00 | yes |
| Test Lead 07 | none | no |

Checks:
- Omit `from`: `meta.from` equals `TZ=Asia/Kolkata date +%F`, not the UTC date.
- Run the same request at about 00:30 IST and compare: the default `from` must move with IST, not UTC.
- Both local suites pin the business zone (`todayInTz`, unit test) and pass.

## 6. Authorization, rate limit and revocation tests

- Revocation: `node --env-file=.env.staging scripts/integration-keys.mjs revoke <id>`, then repeat the valid request.
  Expect 401 at once. Other keys keep working.
- Rotation: create a second key, check it returns 200, switch the Notion secret, then revoke the old id.
- Per-key limit: send 31 valid requests in one minute. Expect 429 with `Retry-After: 60` from the route.
- Database limit (route bypassed): call the RPC directly with service role from a server-side script only
  (not from Notion). The 61st call in one minute returns `PT429`.
- Per-IP limit: 61 unauthenticated requests in one minute from one client. Expect 429 after 60.
- Expired key: set `expires_at` to a past time in the staging SQL editor
  and expect 401.

## 7. Cleanup and stop conditions

- Stop immediately if `select count(*) from leads where email not like '%@test.invalid'` returns anything on staging.
- After testing: revoke all staging keys (`revoke <id>`), set `NOTION_INTEGRATION_ENABLED` off on Preview, and
  pause or delete the staging project.
- Never copy staging keys or Notion secrets into the repo or chat.

## 8. Before production (not done here)

- Put a Vercel Firewall or Cloudflare rate rule on `/api/integrations/notion/leads` (the in-memory limits reset on deploy).
- One key per Worker, expiry on, calendar reminder to rotate.
- Privacy notice: lead names are sent to Notion.
- Apply migrations to production only after the staging run passes all steps above.
