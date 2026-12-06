import { authGuard, denyUnless, fail } from "../_lib/helpers";
import type { NextRequest } from "next/server";
import {
  createLinearIssue,
  findOrCreateLabel,
  linearFetch,
} from "@/lib/linear";

const LINEAR_API_KEY = process.env.LINEAR_API_KEY;

export async function POST(request: NextRequest): Promise<Response> {
  if (!LINEAR_API_KEY) return fail("Linear not configured", 500);

  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);
  const denied = await denyUnless(auth, "report");
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON body");
  }

  const {
    error,
    stack,
    screen,
    endpoint,
    logs,
    version,
    patch,
    platform,
    osVersion,
    fatal,
  } = body || {};

  if (!error) return fail("Missing error field");

  try {
    const shortError =
      error.length > 80 ? error.substring(0, 77) + "..." : error;

    const description = [
      "## Error",
      "```",
      error,
      "```",
      "",
      "## Where",
      `- Screen: ${screen || "unknown"}`,
      `- Endpoint: ${endpoint || "n/a"}`,
      `- App: v${version || "?"} (patch ${patch ?? 0})`,
      `- Fatal: ${fatal ? "yes" : "no"}`,
      "",
      "## Stack trace",
      "```",
      stack || "no stack trace",
      "```",
      "",
      "## App logs (last 2 min)",
      "```",
      typeof logs === "string" && logs.trim() ? logs : "(no logs captured)",
      "```",
      "",
      "## Device",
      `- Platform: ${platform || "unknown"}`,
      `- OS: ${osVersion || "unknown"}`,
      "",
      `Reported by ${auth.user.email} at ${new Date().toISOString()}`,
    ].join("\n");

    // Find or create the "mobile" label
    const mobileLabelId = await findOrCreateLabel("mobile");
    const autoLabelId = await findOrCreateLabel("auto-reported");

    const labelIds = [mobileLabelId, autoLabelId].filter(Boolean);

    const issue = await createLinearIssue({
      title: `[Mobile] ${shortError}`,
      description,
    });

    // Attach labels separately if we have them
    if (issue?.id && labelIds.length > 0) {
      const labelMutation = `
        mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
          issueUpdate(id: $id, input: $input) { success }
        }
      `;
      await linearFetch(labelMutation, {
        id: issue.id,
        input: {
          labelIds,
        },
      });
    }

    return Response.json({
      success: true,
      issue: issue
        ? { id: issue.id, url: issue.url, identifier: issue.identifier }
        : null,
    });
  } catch (err) {
    return fail((err as Error).message || "Failed to create Linear issue", 500);
  }
}
