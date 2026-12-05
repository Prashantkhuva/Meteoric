// leads_list and lead_get: thin wrappers over getLeadsPaginated / getLeadById (injected in ctx.deps.read).
// Lead fields come from the public contact form, so everything except status and scoring is untrusted.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, leadView } from "../shape.js";

export const paginationInput = {
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
  search: z.string().max(200).optional(),
  status: z.string().max(50).optional(),
  col: z.string().max(50).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
  sort: z.string().max(50).optional(),
};

export const leadsList = defineTool({
  name: "leads_list",
  tier: "read",
  description:
    "List or search leads (name, email, company), newest first by default. Paged.",
  inputSchema: z.object({
    ...paginationInput,
    score: z.string().max(50).optional(),
    source: z.string().max(50).optional(),
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.listLeads(args);
    if (failed(r)) return { error: "Could not load leads." };
    return { items: r.data.map(leadView), total: r.total };
  },
});

export const leadGet = defineTool({
  name: "lead_get",
  tier: "read",
  description: "Get one lead by id.",
  inputSchema: z.object({ id: z.number().int().min(1) }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.getLead(args.id);
    if (failed(r)) return { error: "Lead not found." };
    return { lead: leadView(r) };
  },
});
