import type { NextRequest } from "next/server";
import { authGuard, fail } from "../../_lib/helpers";
import { getPermissionsForAuth } from "@/lib/admin-permissions";
import { roleAllowed } from "@/lib/lead-hunter/api";

// Bearer auth, then superadmin/admin only. Returns the user-scoped Supabase client (RLS applies), never service role.
export async function leadSearchAccess(request: NextRequest) {
  const auth = await authGuard(request);
  if (!auth) return { response: fail("Unauthorized", 401) };

  let ctx = null;
  try {
    ctx = await getPermissionsForAuth(auth);
  } catch {
    ctx = null;
  }
  if (!ctx) return { response: fail("Unauthorized", 401) };
  if (!roleAllowed(ctx)) return { response: fail("Not allowed.", 403) };
  return { supabase: auth.supabase };
}

export function send(result: { status: number; body: unknown }): Response {
  return Response.json(result.body, { status: result.status });
}
