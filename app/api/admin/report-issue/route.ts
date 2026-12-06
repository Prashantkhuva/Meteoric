import { authGuard, denyUnless, fail } from "../_lib/helpers";
import type { NextRequest } from "next/server";
import { createLinearIssue, findOrCreateLabel } from "@/lib/linear";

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

  const { issueType, title, description, version, patch, platform, osVersion } =
    body || {};

  if (!title?.trim()) return fail("Missing title");
  if (!description?.trim()) return fail("Missing description");

  try {
    const shortTitle =
      title.length > 80 ? title.substring(0, 77) + "..." : title;

    const prefix =
      issueType === "bug"
        ? "[Bug]"
        : issueType === "suggestion"
          ? "[Suggestion]"
          : "[Feedback]";

    const descriptionMd = [
      "## Description",
      description,
      "",
      "## Type",
      issueType || "unknown",
      "",
      "## Device",
      `- Platform: ${platform || "unknown"}`,
      `- OS: ${osVersion || "unknown"}`,
      `- App: v${version || "?"} (patch ${patch ?? 0})`,
      "",
      ` Reported by ${auth.user.email} at ${new Date().toISOString()}`,
    ].join("\n");

    const mobileLabelId = await findOrCreateLabel("mobile");
    const userLabelId = await findOrCreateLabel("user-reported");
    const typeLabelId = await findOrCreateLabel(issueType || "feedback");
    const labelIds = [mobileLabelId, userLabelId, typeLabelId].filter(Boolean);

    const issue = await createLinearIssue({
      title: `[Mobile] ${prefix} ${shortTitle}`,
      description: descriptionMd,
      labelIds,
    });

    return Response.json({
      success: true,
      issue: issue
        ? { id: issue.id, url: issue.url, identifier: issue.identifier }
        : null,
    });
  } catch (err) {
    return fail((err as Error).message || "Failed to create issue", 500);
  }
}
