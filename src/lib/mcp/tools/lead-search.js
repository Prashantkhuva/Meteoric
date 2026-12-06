// Lead Hunter reads: budget usage, recent search jobs, one job, and prospects. Wrappers over the
// lead-hunter api (getUsage, listJobs, getJob) and listProspects, injected in ctx.deps.read.
// Prospects are scraped from the web, so their fields are untrusted.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { splitUntrusted } from "../shape.js";

const body = (r) => (r.status === 200 ? r.body : { error: r.body.error });

export const leadSearchUsage = defineTool({
  name: "lead_search_usage",
  tier: "read",
  description: "This month's lead search budget: used, limit, percent, level.",
  inputSchema: z.object({}),
  async handler(_args, ctx) {
    return body(await ctx.deps.read.leadSearchUsage());
  },
});

export const leadSearchJobs = defineTool({
  name: "lead_search_jobs",
  tier: "read",
  description: "The 15 most recent lead search jobs.",
  inputSchema: z.object({}),
  async handler(_args, ctx) {
    return body(await ctx.deps.read.leadSearchJobs());
  },
});

export const leadSearchJobGet = defineTool({
  name: "lead_search_job_get",
  tier: "read",
  description: "Get one lead search job by id.",
  inputSchema: z.object({ id: z.number().int().min(1) }),
  async handler(args, ctx) {
    return body(await ctx.deps.read.leadSearchJob(args.id));
  },
});

export const prospectsList = defineTool({
  name: "prospects_list",
  tier: "read",
  description:
    "List Lead Hunter prospects, most recently updated first. Default 50, max 500.",
  inputSchema: z.object({ limit: z.number().int().min(1).max(500).optional() }),
  async handler(args, ctx) {
    const rows = await ctx.deps.read.listProspects(args.limit ?? 50);
    return {
      items: rows.map((r) =>
        splitUntrusted(r, ["id", "city", "status"], "scraped", "prospects"),
      ),
    };
  },
});
