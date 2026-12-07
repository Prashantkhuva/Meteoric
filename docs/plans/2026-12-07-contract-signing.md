# Plan: client contract signing

Status: draft for approval. Nothing in this plan is built yet.

## 1. Goal

The admin sends a project's agreement to the client. The client opens a link, reads it, proves they
control their email, signs, and both sides get the signed PDF. The admin tracks it on web and mobile.

## 2. Decisions

| # | Decision | Recommendation | Why |
|---|----------|----------------|-----|
| 1 | Signature input | Draw pad first, photo upload as second option | A drawn signature is already transparent |
| 2 | Background removal | Do it in the client's browser (canvas threshold), not Cloudinary | A signature is sensitive. Ink on paper does not need AI removal |
| 3 | File storage | Private Supabase Storage bucket `contracts` | Same access rules as the rest of the data |
| 4 | Signer check | One-time code to the client's email | A link alone can be forwarded |
| 5 | Our signature | Admin presses "Countersign" after the client signs | No signature is applied without a human action |
| 6 | Records | Own `contracts` table with versions | An edited agreement must not change what was signed |
| 7 | Aadhaar eSign | Not now. Later, optional, for high value contracts | Paid third party (Leegality, Digio and similar) |

### About Cloudinary

The account is on the Free plan (1.28 of 25 credits used). Cloudinary says it will deprecate the
Background Removal add-on, and accounts created after 1 February 2026 cannot subscribe to it. The
`e_background_removal` transformation replaces it and counts as a special transformation.
If Cloudinary is still wanted: signed server upload, `type: authenticated`, delete the original photo
after processing, never a public URL.

## 3. Legal position (not legal advice)

- IT Act 2000, section 10A: a contract is not unenforceable only because it was formed electronically.
- A drawn or scanned signature is not a section 3A "electronic signature". Its weight as proof depends on
  the surrounding record: who, when, from where, and which exact document.
- Aadhaar eSign and DSC carry a stronger legal presumption.
- Ask a lawyer or CA before launch: agreement wording, stamp duty in your state, and which document
  types cannot be signed electronically.

## 4. Flow

1. Admin opens a project and presses **Send for signature**.
2. Server builds the agreement PDF, stores the bytes, stores their SHA-256, freezes the data used
   (names, scope, fees, dates) as a snapshot.
3. Client receives an email with a link. The link expires in 14 days.
4. Client opens the link and sees the PDF. Event: `viewed`.
5. Client asks for a code, receives it by email, enters it. Event: `otp_verified`.
6. Client types their full name, ticks the consent box, draws or uploads a signature.
7. Server validates the image, stamps it on the stored PDF, appends a **signature certificate page**
   (signer, email, time, IP, document hash, event list), stores the result and its hash.
8. Admin gets a push notification and email. Admin presses **Countersign**.
9. Both sides get the final PDF by email.

Other outcomes: client declines (with reason), link expires, admin voids, admin sends a new version
(the old one becomes `voided`).

## 5. Data model (additive migration)

`contracts`: `id bigint identity`, `project_id`, `client_id`, `version int`, `status`
(`sent`, `viewed`, `signed`, `completed`, `declined`, `expired`, `voided`), `snapshot jsonb`,
`pdf_path`, `pdf_sha256`, `signed_pdf_path`, `signed_pdf_sha256`, `token_hash unique`, `expires_at`,
`signer_name`, `signer_email`, `consent_text`, `signed_at`, `countersigned_at`, `created_by`.

`contract_events`: `id`, `contract_id`, `event`, `at`, `ip`, `user_agent`, `meta jsonb`.
Insert only. No update or delete policy.

`contract_otps`: `contract_id`, `code_hash`, `expires_at`, `attempts`.

Access:
- RLS on all three. Staff access through `app_has_permission`. No anonymous policy at all.
- The public signing page talks only to server code, which uses the service role after it checks the token.
- Signing runs in one database function with a row lock, so one contract cannot be signed twice.
- A rollback script is written with the migration.

## 6. Security

| Threat | Control |
|--------|---------|
| Guessing links | 32 random bytes; only the SHA-256 of the token is stored |
| Forwarded link | Email code: 6 digits, 10 minutes, 5 attempts, stored hashed |
| Code spam | Turnstile, per contract and per IP limits |
| Token leaking to analytics | `/sign/*` loads no analytics (today the root layout loads Ahrefs and Vercel Analytics), `Referrer-Policy: no-referrer`, `noindex`, no token in logs |
| Hostile upload | PNG or JPEG only, size and pixel limits, server re-encodes with `sharp` (strips metadata) |
| Document changed after sending | Stored bytes and hash; the signature is stamped on those bytes |
| Signing twice or after voiding | Status check inside the locked database function |
| Agent signing on a client's behalf | No MCP or admin tool can sign for the client |

## 7. Changes by area

**Dependencies:** add `pdf-lib` (stamp on stored bytes). Move `sharp` from `devDependencies` to `dependencies`.

**Server:** `src/lib/contracts/` (create, token, otp, stamp, events), routes `/sign/[token]` and its actions,
emails: invite, code, signed, completed.

**Web admin:** project drawer: Send for signature, status, timeline, resend, void, countersign, download.
Settings: upload our signature once.

**Mobile:** project screen: same actions and status; push notification when a client signs.

**MCP:** `contracts_list`, `contract_get` (read); `contract_send`, `contract_void` (confirm).

**Agreement text:** add the fee amount and payment schedule. Today it only points to "the approved proposal".

## 8. Phases

| Phase | Result | Done when |
|-------|--------|-----------|
| 0 | PR #32 merged and released; lawyer check started | build 36 live |
| 1 | Migration, bucket, send, view link, draw signature, email code, signed PDF with certificate | a test contract signs end to end; RLS and token tests pass |
| 2 | Countersign, web admin screens, emails | admin completes a contract from the web |
| 3 | Mobile screens, push, MCP tools | same from the phone |
| 4 | Photo upload with browser background cleanup | photo of a signature on paper stamps cleanly |
| 5 (optional) | Aadhaar eSign provider | only if a client or lawyer requires it |

Tests per phase: wrong, expired and reused tokens; wrong code and attempt limit; two parallel sign
requests; oversized and non-image uploads; hash of the stored PDF matches the certificate.

## 9. Needed from the owner

1. Approve or change the decisions in section 2.
2. Permission to apply the additive migration and create the private bucket on the live Supabase project.
3. Your signature image, uploaded in app settings (do not send it in chat).
4. Confirm Turnstile keys are set in Vercel (not checked: the Vercel connector is not signed in).
5. Lawyer or CA review before the first real client.

## Sources

- [Are electronic signatures legally valid in India (Adira Law)](https://adiralaw.com/journal/electronic-signature-validity-india)
- [E-signing of contracts in India (Lexology)](https://www.lexology.com/library/detail.aspx?g=c49488a8-7417-4920-a056-b7d1e4cd363b)
- [What is eSign (Leegality)](https://www.leegality.com/blog/what-is-esign)
- [Cloudinary AI Background Removal add-on](https://cloudinary.com/documentation/cloudinary_ai_background_removal_addon)
- [Cloudinary Free plan FAQ](https://cloudinary.com/documentation/developer_onboarding_faq_free_plan)
