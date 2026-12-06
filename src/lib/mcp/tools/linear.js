// Change-tier Linear tools: wrappers over createLinearIssue / updateIssue from src/lib/linear.ts
// (ctx.deps.write). Output is trimmed to id, identifier, url (and state name).
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed } from "../shape.js";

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
