import { authGuard, denyUnless, fail } from "../_lib/helpers";
import type { NextRequest } from "next/server";
import {
  countersignContract,
  createContract,
  getCountersignaturePreview,
  hasCountersignature,
  saveCountersignature,
} from "@/lib/contracts/service";
import { createServiceClient } from "@/lib/supabase/service";

// POST /api/admin/contracts — mobile contract actions. The Bearer user's data client runs every query (RLS applies);
// the service client is used only for the private bucket and the signing email, after the permission check.
export async function POST(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) || {};
  } catch {
    return fail("Invalid JSON body");
  }
  const { action } = body;
  const need =
    action === "list" ||
    action === "signature_status" ||
    action === "signature_preview"
      ? "view"
      : "write";
  const denied = await denyUnless(auth, need);
  if (denied) return denied;

  const db = auth.supabase;
  const service = createServiceClient();
  if (!service) return fail("Service not configured", 500);
  const num = (v: unknown) =>
    Number.isInteger(v) && (v as number) > 0 ? (v as number) : null;

  if (action === "list") {
    const projectId = num(body.projectId);
    if (!projectId) return fail("Missing projectId");
    const { data, error } = await db
      .from("contracts")
      .select(
        "id, project_id, version, status, signer_email, signed_at, countersigned_at, expires_at",
      )
      .eq("project_id", projectId)
      .order("version", { ascending: false });
    if (error) return fail("Could not load contracts", 500);
    return Response.json({ success: true, data: data ?? [] });
  }

  if (action === "send") {
    const projectId = num(body.projectId);
    if (!projectId) return fail("Missing projectId");
    const email =
      typeof body.email === "string" && body.email.trim()
        ? body.email.trim()
        : null;
    const r = await createContract(db, service, projectId, email);
    return r.ok
      ? Response.json({ success: true, signerEmail: r.signerEmail })
      : fail(r.error);
  }

  if (action === "void") {
    const id = num(body.id);
    if (!id) return fail("Missing id");
    const { data, error } = await db
      .from("contracts")
      .update({ status: "voided", updated_at: new Date().toISOString() })
      .eq("id", id)
      .in("status", ["sent", "viewed"])
      .select("id");
    if (error || !data?.length)
      return fail("This contract cannot be cancelled");
    return Response.json({ success: true });
  }

  if (action === "countersign") {
    const id = num(body.id);
    if (!id) return fail("Missing id");
    const { data: who } = await db.auth.getUser();
    const r = await countersignContract(
      db,
      service,
      id,
      who?.user?.email || "Meteoric",
    );
    return r.ok ? Response.json({ success: true }) : fail(r.error);
  }

  // Meteoric's own countersignature image (one shared PNG with a transparent background).
  if (action === "signature_status") {
    return Response.json({
      success: true,
      saved: await hasCountersignature(service),
    });
  }

  if (action === "signature_preview") {
    const preview = await getCountersignaturePreview(service);
    return Response.json({ success: true, saved: !!preview, ...preview });
  }

  if (action === "save_signature") {
    const r = await saveCountersignature(service, body.signature);
    return r.ok ? Response.json({ success: true }) : fail(r.error);
  }

  return fail(`Unknown action: ${String(action)}`);
}
