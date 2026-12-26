# Admin MCP runbook

The admin MCP server is the route `app/api/mcp/route.ts` (Streamable HTTP). Production URL: `https://withmeteoric.com/api/mcp`. Only a superadmin can use it: the gate (`src/lib/mcp/auth.js`) rejects any other role with 403, and it rejects tokens that do not come from the OAuth flow (no `client_id` claim) with 401. Tools are limited to 60 calls per minute per user, counted per server instance.

## 1. Connecting a client

Supabase Auth is the OAuth 2.1 authorization server. The consent page is `/oauth/consent` in this app, and it approves only a superadmin. The server publishes its OAuth metadata at `/.well-known/oauth-protected-resource`, so a client only needs the MCP URL.

- **claude.ai connector:** add a custom connector with the remote URL `https://withmeteoric.com/api/mcp`. Claude then runs the OAuth flow and opens the consent page.
- **Claude Code:** `claude mcp add --transport http <name> https://withmeteoric.com/api/mcp`, then authorize it from `/mcp` inside Claude Code. (Syntax taken from `claude mcp add --help`.)
- **ChatGPT and other remote-MCP clients:** same URL. The client registers itself (dynamic client registration), then the consent page shows that client's name and redirect URI. Approve each client separately.

If the consent page denies you, check that your account has the `superadmin` role.

## 2. Switches

Both are environment variables on Vercel, set in the Production environment. Do not print or paste their values.

- `MCP_ENABLED`: must equal exactly `"true"`. Anything else, or unset, and the route answers 503 "MCP disabled" before it touches the database. This is the kill switch for everything.
- `MCP_WRITES_ENABLED`: must equal exactly `"true"` for Change and Confirm tools. Otherwise those calls are rejected with "writes disabled" and read tools keep working.

State as of 2026-12-06: both are on in production. A change to an environment variable needs a new deployment to take effect.

## 3. Revoking a client

Revoke the OAuth client or its grant in the Supabase dashboard under Authentication, OAuth Server, for that `client_id`. New requests from that client then fail at the gate (the gate asks Supabase Auth to validate the token each time, so a revoked session is rejected at once). The audit log keeps the history. To stop everything at once, set `MCP_ENABLED` to anything other than `"true"` and redeploy.

## 4. Audit log

Every tool call writes one row to `public.mcp_audit_log`. Columns: `id`, `created_at`, `user_id`, `client_id`, `tool`, `tier` (`read`, `change`, `confirm`), `args_redacted` (jsonb), `outcome` (`ok`, `error`, `rejected`, `confirm_issued`, `confirm_used`), `duration_ms`. Secrets and bank fields are dropped from the arguments, long digit runs are masked and long strings are cut. The table is readable only with the service role, so use the Supabase SQL editor:

```sql
select created_at, client_id, tool, tier, outcome, duration_ms, args_redacted
from public.mcp_audit_log
order by created_at desc
limit 50;
```

Inside an MCP client, the `audit_recent` tool shows the signed-in user's latest entries (default 20, max 50). The table is defined in `supabase/proposed/mcp/01_mcp_audit_and_confirm.sql`.

## 5. Adding a tool

1. Add a row to `docs/mcp-action-map.md` naming the existing function it wraps, its tier and its permission check. A tool wraps an existing function; it does not copy logic.
2. Pick the tier: read, change (reversible, runs at once) or confirm (preview plus single-use token; needs a `preview` function).
3. Write the tool with `defineTool` in `src/lib/mcp/tools/`. Outsider-written text goes through `untrusted()` or `splitUntrusted()`. Bank numbers go through `maskBankAccount`. Add any new read to `src/lib/mcp/read-deps.ts` (or `write-deps.ts`).
4. Register it in `src/lib/mcp/tools/index.js`. A duplicate name throws at load.
5. Add tests under `tests/` (see `tests/mcp-tools-read-phase4.test.mjs`). The share-token test in `tests/mcp-share-token.test.mjs` runs every read tool, so give it a fixture for any new read dep.
6. Run `npm test`.

## 6. Email rule

`email_send` is a Confirm tool. Every recipient must already be an email in the `leads` or `clients` table (matched case-insensitively). Unknown addresses are rejected at the preview step and again at send time, so nothing is sent and no confirm token is issued. There is no override.

`whatsapp_send` is a Confirm tool. The number must already be a phone on a lead or client. `kind: "text"` and `kind: "document"` (`document: { type, id }`, optional caption in `text`; types as in `document_pdf`) work only if that customer messaged in the last 24 hours; otherwise use `kind: "template"` with `consent: true` (Meta charges for it). Both rules run at the preview step and again at send time. It needs `WHATSAPP_ENABLED=true`, `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`, and the `whatsapp_messages` table. Email sends also copy to WhatsApp automatically (see "Email and WhatsApp together" in `docs/whatsapp-cloud-api-plan.md`). `document` also needs the service role key: it creates the private `whatsapp-docs` storage bucket on first use.
