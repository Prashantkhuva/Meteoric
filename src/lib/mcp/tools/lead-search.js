// Lead Hunter reads: budget usage, recent search jobs, one job, and prospects. Wrappers over the
// lead-hunter api (getUsage, listJobs, getJob) and listProspects, injected in ctx.deps.read.
// Prospects are scraped from the web, so their fields are untrusted.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { splitUntrusted } from "../shape.js";
import { createEnabled } from "../../lead-hunter/api.js";
import { planSearchRequest } from "../../lead-hunter/search.js";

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

// Confirm tier. Mirrors createJob's order: kill switch, then input plan, then budget. The worker decides
// cache hits and the app cannot know in advance, so the preview always shows the worst case: 1 search.
const searchInput = z.object({
  city: z.string().min(2).max(80),
  category: z.string().min(2).max(80),
  maxResults: z.number().int().min(1).max(50).optional(),
  forceRefresh: z.boolean().optional(),
});
const DISABLED = { error: "Lead search creation is disabled." };

export const leadSearchRun = defineTool({
  name: "lead_search_run",
  tier: "confirm",
  description:
    "Queue a Lead Hunter search for a city and business type. Worst case it uses 1 search of the monthly budget. Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to queue it.",
  inputSchema: searchInput,
  async preview(args, ctx) {
    if (!createEnabled(ctx.env)) return DISABLED;
    const plan = planSearchRequest(args);
    if (!plan.ok) return { error: plan.error };
    const usage = await ctx.deps.read.leadSearchUsage();
    if (usage?.status !== 200)
      return { error: "Could not check the search budget." };
    const { used, limit, level } = usage.body;
    if (level === "blocked")
      return { error: "This month's search limit is reached. Try next month." };
    const remaining = limit - used;
    return {
      summary: `Search "${plan.row.category}" in ${plan.row.city} (up to ${plan.row.max_results} results). Worst case 1 search will be used; it is not known in advance whether the worker finds it cached. Monthly budget: ${used} of ${limit} used, ${remaining} remaining.`,
      search: {
        city: plan.row.city,
        category: plan.row.category,
        max_results: plan.row.max_results,
        force_refresh: plan.row.force_refresh,
      },
      worst_case_searches: 1,
      budget: { used, limit, remaining, level },
    };
  },
  async handler(args, ctx) {
    if (!createEnabled(ctx.env)) return DISABLED;
    const r = await ctx.deps.write.createLeadSearch(args, ctx.env);
    if (r?.status !== 201)
      return { error: r?.body?.error ?? "Could not queue the search." };
    return { ok: true, id: r.body.id, status: r.body.status };
  },
});
