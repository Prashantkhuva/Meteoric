import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runOverdueCheck } from "@/lib/overdue-invoices";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest): Promise<Response> {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  // Fail closed: no secret configured means no cron job runs.
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Same client the cron used before (no cookies, so anon). Behaviour unchanged by the auth fix.
    const supabase = await createClient();
    if (!supabase) throw new Error("Supabase not configured");
    const result = await runOverdueCheck(supabase);
    return NextResponse.json({
      ok: true,
      sent: result.sent,
      errors: result.errors,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
