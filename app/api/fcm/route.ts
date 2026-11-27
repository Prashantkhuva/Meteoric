import { authGuard, fail } from "../admin/_lib/helpers";
import type { NextRequest } from "next/server";

// POST /api/fcm — register or remove FCM token
export async function POST(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON body");
  }

  const { action, token, platform } = body || {};

  if (action === "register") {
    if (!token) return fail("Missing token");
    // auth.supabase carries the caller's own JWT, so RLS limits this to their rows.
    const supabase = auth.supabase;

    const { error } = await supabase.from("fcm_tokens").upsert(
      {
        user_id: auth.user.id,
        token,
        platform: platform || "android",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "token" }
    );

    if (error) return fail(error.message);
    return Response.json({ success: true });
  }

  if (action === "remove") {
    if (!token) return fail("Missing token");
    const { error } = await auth.supabase
      .from("fcm_tokens")
      .delete()
      .eq("token", token)
      .eq("user_id", auth.user.id);

    if (error) return fail(error.message);
    return Response.json({ success: true });
  }

  return fail(`Unknown action: ${action}`);
}
