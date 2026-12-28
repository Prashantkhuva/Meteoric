import { authGuard, denyUnless, jsonToFormData, fail } from "../_lib/helpers";
import {
  getClientsPaginated,
  getClientRollups,
  getNeedsMove,
  getClientSummary,
  getClients,
  addClient,
  updateClient,
  updateClientStatus,
  deleteClient,
  toggleChecklistItem,
} from "../../../admin/actions";
import type { NextRequest } from "next/server";

export async function POST(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON body");
  }

  const { action, ...payload } = body || {};

  const ACTION_PERMS: Record<string, string> = {
    list: "view",
    simple: "view",
    summary: "view",
    rollups: "view",
    needs_move: "view",
    add: "write",
    update: "write",
    status: "write",
    delete: "write",
    checklist_toggle: "write",
  };
  const denied = await denyUnless(auth, ACTION_PERMS[action] || "write");
  if (denied) return denied;

  try {
    switch (action) {
      case "list":
        return Response.json(await getClientsPaginated(payload));
      case "simple":
        return Response.json({ data: await getClients() });
      case "summary":
        return Response.json(await getClientSummary(payload.id));
      case "needs_move":
        return Response.json(await getNeedsMove());
      case "rollups":
        return Response.json(await getClientRollups(payload.ids));
      case "add":
        return Response.json(await addClient(jsonToFormData(payload)));
      case "update":
        return Response.json(await updateClient(jsonToFormData(payload)));
      case "status":
        return Response.json(
          await updateClientStatus(payload.id, payload.status),
        );
      case "delete":
        return Response.json(await deleteClient(payload.id));
      case "checklist_toggle":
        return Response.json(
          await toggleChecklistItem(payload.id, Boolean(payload.done)),
        );
      default:
        return fail(`Unknown action: ${action}`);
    }
  } catch (err) {
    return fail(
      (err as Error).message || "Failed to process client action",
      500,
    );
  }
}
