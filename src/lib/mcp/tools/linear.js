// Linear tools: wrappers over listIssues (read), createLinearIssue and updateIssue (change) from
// src/lib/linear.ts. Change output is trimmed to id, identifier, url (and state name).
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, splitUntrusted } from "../shape.js";

const ISSUE_PLAIN = [
  "id",
  "identifier",
  "url",
  "priority",
  "estimate",
  "state",
  "createdAt",
  "updatedAt",
];

export const linearListIssues = defineTool({
  name: "linear_list_issues",
  tier: "read",
  description:
    "List issues in the team's Linear workspace, newest first. Filter by state name, assignee display name (or unassigned) and title text. Paged with the returned endCursor as after.",
  inputSchema: z.object({
    status: z.string().max(100).optional(),
    assignee: z.string().max(100).optional(),
    search: z.string().max(200).optional(),
    limit: z.number().int().min(1).max(100).optional(),
    after: z.string().max(200).optional(),
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.listLinearIssues({
      status: args.status ?? "all",
      assignee: args.assignee ?? "all",
      search: args.search ?? "",
      limit: args.limit ?? 25,
      after: args.after,
    });
    if (failed(r)) return { error: "Could not load Linear issues." };
    return {
      issues: r.issues.map(
        // Display-only fields (avatar url, state color) are dropped.
        // eslint-disable-next-line no-unused-vars
        ({ assigneeAvatar, stateColor, ...i }) =>
          splitUntrusted(i, ISSUE_PLAIN, "submitted", "linear.issue"),
      ),
      hasNextPage: r.hasNextPage,
      endCursor: r.endCursor,
    };
  },
});

// Change tier below.

export const linearCreateIssue = defineTool({
  name: "linear_create_issue",
  tier: "change",
  description:
    "Create an issue in the team's Linear workspace. Returns its id, identifier and url.",
  inputSchema: z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(5000),
  }),
  async handler(args, ctx) {
    const issue = await ctx.deps.write.createLinearIssue(args);
    if (failed(issue)) return { error: "Could not create the issue." };
    const { id, identifier, url } = issue;
    return { ok: true, issue: { id, identifier, url } };
  },
});

export const linearUpdateStatus = defineTool({
  name: "linear_update_status",
  tier: "change",
  description:
    "Move a Linear issue to another workflow state, given the issue id and the target state id.",
  inputSchema: z.object({
    issueId: z.string().min(1).max(100),
    stateId: z.string().min(1).max(100),
  }),
  async handler(args, ctx) {
    const issue = await ctx.deps.write.updateLinearIssue(args);
    if (failed(issue)) return { error: "Could not update the issue." };
    const { id, identifier, url, state } = issue;
    return { ok: true, issue: { id, identifier, url, state: state?.name } };
  },
});
