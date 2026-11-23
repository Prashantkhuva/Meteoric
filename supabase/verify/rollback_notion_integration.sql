-- ROLLBACK for the Notion integration (20261121000003, 20261122000001).
-- Step 1 (always): remove the read path. Without the function, the endpoint cannot read any lead,
--   even if the route is still deployed. Keys and rate rows are kept, so re-enabling is one re-apply.
-- Step 2 (only if you decide to delete keys and rate data): run the two DROP TABLE lines.
--   Dropping integration_keys is IRREVERSIBLE: every Notion key is lost and must be recreated.
-- Turn the Vercel flag off too (NOTION_INTEGRATION_ENABLED), then redeploy; see the plan.

begin;

drop function if exists public.integration_leads(text, text, date, date, int, text);

-- Step 2 (optional, irreversible for key data):
-- drop table if exists public.integration_rate;
-- drop table if exists public.integration_keys;

commit;
