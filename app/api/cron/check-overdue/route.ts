import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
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
    // Service role on purpose: the cron has no signed-in user, and the invoice policies only let signed-in
    // users read, so an anon client would see no invoices and send nothing.
    const supabase = createServiceClient();
    if (!supabase) throw new Error("Supabase not configured");
    const result = await runOverdueCheck(supabase);
    return NextResponse.json({
      ok: true,
      sent: result.sent,
      errors: result.errors,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 500 },
    );
  }
}
