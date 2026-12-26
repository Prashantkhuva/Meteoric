# WhatsApp Cloud API Plan

Status: planning. No number yet. No code written.

Written for: the owner and engineers who will build the WhatsApp send and reply flow.

## Goal

Send WhatsApp template messages to leads and clients from the admin app or the admin MCP tool. Show replies in the admin app.

Out of scope: voice calls, bulk marketing, WhatsApp Web automation (ToS violation, ban risk).

## Rules

- Only transactional use: invoice ready, proposal link, booking confirm.
- Recipient must have opted in. No consent, no send.
- Outside the 24-hour customer service window, only approved templates may be sent.
- Sending is outward-facing. MCP tool is confirm tier with preview.

## Phase 0: Before the number arrives

1. Create Meta Business Manager (business.facebook.com).
2. Prepare business legal name, address, website, registration docs (for verification).
3. Add WhatsApp opt-in checkbox to lead and client forms. Store consent with timestamp.
4. Draft utility template text, for example: `Hi {{1}}, invoice {{2}} is ready.`

## Phase 1: Number setup

1. Get a number that is not registered on WhatsApp (personal or Business app). It must receive SMS or call for OTP.
2. If the number is already on WhatsApp, do not delete or migrate it without a backup plan. Personal chats can be lost. Prefer a dedicated number.
3. Create a Meta developer app, add the WhatsApp product, create the WhatsApp Business Account (WABA).
4. Add the phone number, verify OTP, submit display name for approval.
5. Set the two-step verification PIN. Store it in a secure place, not in the repo.

## Phase 2: Business verification

1. Submit business verification in Business Settings.
2. Until verified, messaging limits are low. Testing continues in parallel.

## Phase 3: Credentials

1. Create a System User. Generate a permanent token with scopes `whatsapp_business_messaging` and `whatsapp_business_management`.
2. Set these in Vercel Production env. Never print values or commit them.

| Name | Purpose |
| --- | --- |
| `WHATSAPP_TOKEN` | Graph API bearer token |
| `WHATSAPP_PHONE_NUMBER_ID` | Sender number ID |
| `WHATSAPP_WABA_ID` | WABA ID (templates) |
| `WHATSAPP_APP_SECRET` | Verify webhook signature |
| `WHATSAPP_VERIFY_TOKEN` | Webhook GET verification |
| `WHATSAPP_ENABLED` | Kill switch, set `false` first |

3. Add the names (not values) to `.env.example`.

## Phase 4: Templates

1. Submit the utility template in WhatsApp Manager.
2. Approval takes minutes to days. If rejected, edit the text and resubmit.

## Phase 5: Code

1. `src/lib/whatsapp/client.ts`: `sendTemplate(to, name, lang, params)`. Pin the Graph API version.
2. `app/api/webhooks/whatsapp/route.ts`:
   - GET: check `hub.verify_token`.
   - POST: verify `X-Hub-Signature-256` with `WHATSAPP_APP_SECRET`. Save inbound replies and status updates.
3. Migration `whatsapp_messages`: direction, wa_id, body, status, lead_id or client_id, created_at. Role-based RLS. Owner approves before apply.
4. Admin: send button and thread view.
   - Server action: `assertCan("write")`, opt-in check, audit log, `WHATSAPP_ENABLED` gate.
   - Thread view uses Realtime or polling.
5. MCP tool `whatsapp_send` (confirm tier):
   - Preview shows recipient, template name, rendered text.
   - Recipient must be a known lead or client number with consent.
6. Tests (`node:test`):
   - Signature verify (valid, invalid, missing).
   - Opt-in gate blocks send.
   - Preview content.
   - Flag off means no send.

## Phase 6: Testing

1. Use Meta test number. Send to allowed test recipients.
2. Reply from your phone. Confirm webhook received, row saved, admin shows it.
3. Confirm status callbacks (sent, delivered, read).

## Phase 7: Production

1. Subscribe the webhook URL in Meta for the `messages` field.
2. Set `WHATSAPP_ENABLED=true`. Enable admin send first. MCP tool later.
3. Rollback: set `WHATSAPP_ENABLED=false`. Sends stop immediately.

## Email and WhatsApp together

Every email that carries a document or a message now also sends a WhatsApp copy, after the email succeeds. It is best effort: the email never fails because of WhatsApp.

| Email | WhatsApp copy |
|---|---|
| Proposal send | Proposal PDF + caption |
| Invoice send | Invoice PDF + caption |
| Payment confirmation (admin, mark paid, Razorpay) | Paid invoice PDF + caption |
| Overdue reminder (cron) | Invoice PDF + caption |
| Custom email to one lead or client | Text of subject + body; attached files go as documents |

Rules: the contact needs a phone; the customer must have messaged in the last 24 hours (otherwise the copy is skipped, nothing is charged); `WHATSAPP_ENABLED=true`. Set `WHATSAPP_AUTO_SEND=false` to turn only the copies off. Contract emails are covered too: the signing link as text, then the signed and the completed PDFs, only when the signer is the client on file. The client welcome email (lead converted to client) sends a text copy too.

## Risks

- Number already on WhatsApp: loss of personal chats if migrated.
- Verification delay: low messaging limits.
- Template rejection: launch delay.
- Token expiry or revocation: sends fail. Monitor errors.
- Meta API version change: pinned version reduces risk, still review yearly.
- Sending without consent: policy violation, account ban.

## Unverified

Current Meta signup UI, pricing, and limits were not checked live. Verify against Meta docs before Phase 1.
