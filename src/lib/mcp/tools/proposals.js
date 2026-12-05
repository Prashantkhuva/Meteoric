// proposals_list and proposal_get: wrappers over getProposalsPaginated / getProposalById (ctx.deps.read).
// The joined lead (name, email, phone, company) is outsider-written, so it is wrapped.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, proposalView } from "../shape.js";
import { paginationInput } from "./leads.js";

export const proposalsList = defineTool({
  name: "proposals_list",
  tier: "read",
  description: "List or search proposals by title or lead name. Paged.",
  inputSchema: z.object(paginationInput),
  async handler(args, ctx) {
    const r = await ctx.deps.read.listProposals(args);
    if (failed(r)) return { error: "Could not load proposals." };
    return { items: r.data.map(proposalView), total: r.total };
  },
});

export const proposalGet = defineTool({
  name: "proposal_get",
  tier: "read",
  description: "Get one proposal by id.",
  inputSchema: z.object({ id: z.number().int().min(1) }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.getProposal(args.id);
    if (failed(r)) return { error: "Proposal not found." };
    return { proposal: proposalView(r) };
  },
});
