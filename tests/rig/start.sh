#!/usr/bin/env bash
# Starts the Next dev server wired to the local mock (start the mock first: node tests/rig/mock-server.mjs &).
# Every external service is mocked or blanked, including Razorpay (api.razorpay.com is rerouted to the mock).
# Production Supabase and live Razorpay are never contacted.
set -e
cd "$(dirname "$0")/../.."
PORT_MOCK=${RIG_PORT:-54399}; PORT_WEB=${RIG_WEB_PORT:-3995}
env \
  NODE_OPTIONS="--require $(pwd -W)/tests/rig/redirect.cjs" RIG_PORT=$PORT_MOCK \
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:$PORT_MOCK NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=rig-anon SUPABASE_SERVICE_ROLE_KEY=rig-service \
  SUPABASE_ACCESS_TOKEN= VERCEL_OIDC_TOKEN= CLOUDFLARE_API_TOKEN= \
  RESEND_API_KEY=re_rig GOOGLE_API=rig-gemini AI_PROVIDER=google OPENROUTER_API= AI_DECISIONS_ENABLED=false DECISIONS_PROVIDER=rules \
  ADMIN_EMAIL=admin@test.invalid ADMIN_CONTACT_EMAIL=admin@test.invalid BILLING_EMAIL=billing@test.invalid SUPPORT_EMAIL=support@test.invalid \
  FROM_EMAIL="Rig <rig@test.invalid>" NOTIFY_WEBHOOK_URL= NOTIFY_CHAT_ID= FCM_PROJECT_ID= FCM_SERVICE_ACCOUNT_KEY= \
  CALCOM_API_KEY= LINEAR_API_KEY= CRON_SECRET=rig-cron \
  NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_rig RAZORPAY_KEY_SECRET=rig-secret RAZORPAY_WEBHOOK_SECRET=whsec_rig \
  TURNSTILE_SECRET_KEY=${RIG_TURNSTILE_SECRET:-} NEXT_PUBLIC_TURNSTILE_SITE_KEY=${RIG_TURNSTILE_SITEKEY:-} \
  NOTION_INTEGRATION_ENABLED=${RIG_NOTION:-} NEXT_PUBLIC_MAINTENANCE_MODE=false NEXT_PUBLIC_SITE_URL=http://localhost:$PORT_WEB \
  npx next dev -p $PORT_WEB > tests/rig/.web.log 2>&1 &
echo $! > tests/rig/.web.pid
