// Change-tier project tools.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { writeResult } from "../shape.js";

const id = z.number().int().min(1);
const PROJECT_STATUSES = [
  "planning",
  "in_progress",
  "review",
  "completed",
  "on_hold",
  "cancelled",
];

export const projectCreate = defineTool({
  name: "project_create",
  tier: "change",
  description:
    "Create a project, optionally linked to a client. Status defaults to planning, currency to INR. Returns the new id.",
  inputSchema: z.object({
    client_id: id.optional(),
    name: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    start_date: z.string().max(20).optional(),
    deadline: z.string().max(20).optional(),
    budget: z.number().min(0).max(999999999).optional(),
    currency: z.string().max(5).optional(),
    services: z.string().max(1000).optional(),
    notes: z.string().max(10000).optional(),
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.createProject(args);
    return writeResult(r, "Could not create project.");
  },
});

export const projectUpdateStatus = defineTool({
  name: "project_update_status",
  tier: "change",
  description:
    "Set a project's status: planning, in_progress, review, completed, on_hold or cancelled.",
  inputSchema: z.object({ id, status: z.enum(PROJECT_STATUSES) }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.updateProjectStatus(args.id, args.status);
    return writeResult(r, "Could not update the project status.");
  },
});
