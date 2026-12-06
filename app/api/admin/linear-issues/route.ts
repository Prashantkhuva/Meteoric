import { authGuard, denyUnless, fail } from "../_lib/helpers";
import type { NextRequest } from "next/server";
import { getIssueStates, linearQuery, updateIssue } from "@/lib/linear";

const LINEAR_API_KEY = process.env.LINEAR_API_KEY;
const LINEAR_TEAM_ID = process.env.LINEAR_TEAM_ID;

interface LinearIssueNode {
  id: string;
  identifier: string;
  title: string;
  url: string;
  priority: string;
  estimate: number | null;
  state: { name: string; color: string };
  assignee: { displayName: string; avatarUrl: string | null } | null;
  labels: { nodes: { name: string }[] };
  createdAt: string;
  updatedAt: string;
}

interface ListIssuesParams {
  status: string;
  assignee: string;
  search: string;
  limit?: number;
  after?: string | null;
}

async function listIssues({
  status,
  assignee,
  search,
  limit = 50,
  after,
}: ListIssuesParams) {
  const filters: unknown[] = [{ team: { id: { eq: LINEAR_TEAM_ID } } }];
  if (status && status !== "all") {
    filters.push({ state: { name: { eq: status } } });
  }
  if (assignee && assignee !== "all") {
    if (assignee === "unassigned") {
      filters.push({ assignee: { is: { eq: null } } });
    } else {
      filters.push({ assignee: { displayName: { eq: assignee } } });
    }
  }
  if (search?.trim()) {
    filters.push({ title: { contains: search.trim() } });
  }

  const query = `
    query Issues($filter: IssueFilter, $first: Int, $after: String) {
      issues(filter: $filter, first: $first, after: $after, orderBy: createdAt) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id identifier title url priority estimate
          state { name color }
          assignee { displayName avatarUrl }
          labels { nodes { name } }
          createdAt updatedAt
        }
      }
    }
  `;

  const filter = filters.length === 1 ? filters[0] : { and: filters };

  const data = await linearQuery(query, {
    filter,
    first: limit,
    after: after || null,
  });

  const nodes: LinearIssueNode[] = data.issues.nodes;
  const issues = nodes.map((n) => ({
    id: n.id,
    identifier: n.identifier,
    title: n.title,
    url: n.url,
    priority: n.priority,
    estimate: n.estimate,
    state: n.state.name,
    stateColor: n.state.color,
    assignee: n.assignee?.displayName || null,
    assigneeAvatar: n.assignee?.avatarUrl || null,
    labels: n.labels.nodes.map((l) => l.name),
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  }));

  return {
    issues,
    hasNextPage: data.issues.pageInfo.hasNextPage,
    endCursor: data.issues.pageInfo.endCursor,
  };
}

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
