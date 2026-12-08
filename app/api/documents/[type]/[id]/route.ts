import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getPermissionsForAuth } from "@/lib/admin-permissions";
import { authGuard, denyUnless, fail } from "../../../admin/_lib/helpers";
import {
  DOCUMENT_TYPES,
  renderDocument,
  type DocumentType,
} from "@/lib/documents/render";

// Admin documents as PDF: invoice, receipt (by invoice id, ?payment= optional), proposal (by proposal id),
// agreement, welcome, acceptance (by project id).
// Auth: Bearer token (mobile) or the admin web session cookie. Data reads run as that user, so RLS applies.

async function caller(
  request: NextRequest,
): Promise<{ supabase: SupabaseClient } | { denied: Response }> {
  if (request.headers.get("authorization")) {
    const auth = await authGuard(request);
    const denied = await denyUnless(auth, "view");
    if (denied || !auth) return { denied: denied ?? fail("Unauthorized", 401) };
    return { supabase: auth.supabase as unknown as SupabaseClient };
  }
  const supabase = await createClient();
  if (!supabase) return { denied: fail("Service unavailable", 500) };
  const { data } = await supabase.auth.getUser();
  const ctx = data?.user
    ? await getPermissionsForAuth({ user: data.user, supabase }).catch(
        () => null,
      )
    : null;
  if (!ctx?.perms) return { denied: fail("Unauthorized", 401) };
  if (!ctx.perms.view)
    return { denied: fail("You don't have permission to do this", 403) };
  return { supabase: supabase as unknown as SupabaseClient };
}

function pdf(buffer: Buffer, filename: string): Response {
  return new Response(buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename.replace(/[^\w.-]/g, "-")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string; id: string }> },
) {
  const { type, id } = await params;
  if (!(DOCUMENT_TYPES as readonly string[]).includes(type))
    return fail("Invalid document type", 400);
  if (!/^\d+$/.test(id)) return fail("Invalid id", 400);

  const who = await caller(request);
  if ("denied" in who) return who.denied;

  const payment = request.nextUrl.searchParams.get("payment");
  try {
    const result = await renderDocument(
      who.supabase,
      type as DocumentType,
      Number(id),
      payment ? Number(payment) : null,
    );
    if (!result.ok) return fail(result.message, result.status);
    return pdf(result.buffer, result.filename);
  } catch (err) {
    console.error("[documents] render failed", type, id, err);
    return fail("Could not generate document", 500);
  }
}
