import { authGuard, denyUnless, fail } from "../_lib/helpers";
import type { NextRequest } from "next/server";
import { getIssueStates, listIssues, updateIssue } from "@/lib/linear";

const LINEAR_API_KEY = process.env.LINEAR_API_KEY;

export async function GET(request: NextRequest): Promise<Response> {
  if (!LINEAR_API_KEY) return fail("Linear not configured", 500);

  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);
  const denied = await denyUnless(auth, "view");
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const status = url.searchParams.get("status") || "all";
    const assignee = url.searchParams.get("assignee") || "all";
    const search = url.searchParams.get("search") || "";
    const limit = parseInt(url.searchParams.get("limit") || "50", 10);
    const after = url.searchParams.get("after");

    const result = await listIssues({ status, assignee, search, limit, after });
    const states = await getIssueStates();

    return Response.json({
      success: true,
      ...result,
      states,
    });
  } catch (err) {
    return fail((err as Error).message || "Failed to fetch issues", 500);
  }
}

export async function PATCH(request: NextRequest): Promise<Response> {
  if (!LINEAR_API_KEY) return fail("Linear not configured", 500);

  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);
  const denied = await denyUnless(auth, "write");
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON body");
  }

  const { issueId, title, stateId, assigneeId, priority, comment } = body || {};
  if (!issueId) return fail("Missing issueId");

  try {
    const issue = await updateIssue({
      issueId,
      title,
      stateId,
      assigneeId,
      priority,
      comment,
    });
    return Response.json({ success: true, issue });
  } catch (err) {
    return fail((err as Error).message || "Failed to update issue", 500);
  }
}
