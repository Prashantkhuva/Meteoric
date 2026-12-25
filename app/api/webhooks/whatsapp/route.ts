import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { isTrustedWebhook, verifyChallenge } from "@/lib/whatsapp/core";
import { processWebhook } from "@/lib/whatsapp/webhook";
import { createSupabaseWhatsappStore } from "@/lib/whatsapp/store";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Meta calls this once when the webhook is subscribed: echo the challenge only for our verify token.
export async function GET(request: NextRequest): Promise<Response> {
  const challenge = verifyChallenge(
    request.nextUrl.searchParams,
    process.env.WHATSAPP_VERIFY_TOKEN,
  );
  if (challenge === null)
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return new Response(challenge, { status: 200 });
}

export async function POST(request: NextRequest): Promise<Response> {
  const env = process.env;
  if (
    !env.WHATSAPP_APP_SECRET &&
    !env.CHAKRA_WEBHOOK_SECRET &&
    !env.CHAKRA_WEBHOOK_TOKEN
  )
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  const supabase = createServiceClient();
  if (!supabase)
    return NextResponse.json({ error: "not configured" }, { status: 503 });

  // The signature covers the exact bytes, so read the raw text before any JSON parsing.
  const rawBody = await request.text();
  const result = await processWebhook({
    rawBody,
    signature: null,
    secret: undefined,
    trusted: isTrustedWebhook({
      rawBody,
      hubSignature: request.headers.get("x-hub-signature-256"),
      chakraSignature: request.headers.get("x-chakra-signature-256"),
      token: request.nextUrl.searchParams.get("token"),
      env,
    }),
    store: createSupabaseWhatsappStore(supabase),
  });
  return NextResponse.json(result.body, { status: result.status });
}
