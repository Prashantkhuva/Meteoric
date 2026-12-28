import { z } from "zod";
import { authGuard, denyUnless, jsonToFormData, fail } from "../_lib/helpers";
import { leadsMobileToken } from "@/lib/admin-permissions";
import {
  getLeadsPaginated,
  getLeadStatusCounts,
  getLeadById,
  getLeads,
  addLead,
  updateLead,
  updateLeadStatus,
  updateLeadFollowUp,
  convertLeadToClient,
  deleteLead,
  importLeads,
} from "../../../admin/actions";
import type { NextRequest } from "next/server";

const GENERIC_ERROR = "Something went wrong. Please try again.";

// Lead ids are positive integers. Anything else is bad input, not a database error.
const validId = (id: unknown) => (Number.isSafeInteger(Number(id)) && Number(id) > 0 ? Number(id) : null);

export async function POST(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON body", 400);
  }

  const { action, ...payload } = body || {};

  const ACTION_PERMS: Record<string, string> = {
    list: "view",
    simple: "view",
    get: "view",
    add: "write",
    update: "write",
    status: "write",
    followup: "write",
    convert: "write",
    delete: "write",
    import: "write",
  };
  if (!(action in ACTION_PERMS)) return fail("Unknown action", 400);
  const denied = await denyUnless(auth, ACTION_PERMS[action]);
  if (denied) return denied;

  if (["update", "status", "followup", "convert", "delete"].includes(action) && validId(payload.id) === null) {
    return fail("Invalid lead id", 400);
  }

  // Action errors become a real HTTP error, never a 200 with an error body.
  // Client-facing text is fixed here. Action messages are logged server-side, not returned.
  const respond = (result: unknown): Response => {
    const r = result && typeof result === "object" && !Array.isArray(result) ? (result as { error?: unknown; status?: unknown }) : null;
    if (!r?.error) return Response.json(result);
    const status = typeof r.status === "number" ? r.status : 500;
    if (status >= 500) console.error("[api/admin/leads]", action, r.error);
    return fail(status >= 500 ? GENERIC_ERROR : String(r.error), status);
  };

  // Inside this request, the verified Bearer token is the only identity, and the data client runs as that user.
  return leadsMobileToken.run(auth.token, async () => {
    try {
      switch (action) {
        case "list": {
          const page = await getLeadsPaginated(payload);
          if (!payload.withCounts || (page as { error?: unknown }).error) return respond(page);
          const counts = await getLeadStatusCounts(typeof payload.search === "string" ? payload.search : undefined);
          return respond({ ...page, statusCounts: "counts" in counts ? counts.counts : null });
        }
        case "get": {
          const id = validId(payload.id);
          if (!id) return fail("Invalid id");
          return Response.json({ data: await getLeadById(id) });
        }
        case "simple": {
          const data = await getLeads();
          return Array.isArray(data) ? Response.json({ data }) : respond(data);
        }
        case "add":
          return respond(await addLead(jsonToFormData(payload)));
        case "update":
          return respond(await updateLead(jsonToFormData(payload)));
        case "status":
          return respond(await updateLeadStatus(validId(payload.id)!, payload.status));
        case "followup":
          return respond(await updateLeadFollowUp(jsonToFormData(payload)));
        case "convert":
          return respond(await convertLeadToClient(validId(payload.id)!));
        case "delete":
          return respond(await deleteLead(validId(payload.id)!));
        case "import":
          return respond(await importLeads(payload.rows));
        default:
          return fail("Unknown action", 400);
      }
    } catch (err) {
      if (err instanceof z.ZodError) return fail("Invalid input", 400);
      console.error("[api/admin/leads] unexpected", action, err);
      return fail(GENERIC_ERROR, 500);
    }
  });
}
