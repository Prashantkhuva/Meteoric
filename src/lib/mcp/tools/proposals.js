// proposals_list and proposal_get: wrappers over getProposalsPaginated / getProposalById (ctx.deps.read).
// The joined lead (name, email, phone, company) is outsider-written, so it is wrapped.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, mergeOver, proposalView, writeResult } from "../shape.js";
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

const PROPOSAL_FIELDS = [
  "lead_id",
  "title",
  "content",
  "pricing",
  "currency",
  "timeline",
  "terms",
];

// No status here: status moves through its own tools (send is Confirm tier).
const proposalFields = {
  lead_id: z.number().int().min(1).optional(),
  content: z
    .union([z.string().max(200000), z.record(z.string(), z.unknown())])
    .optional(),
  pricing: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
  currency: z.string().max(10).optional(),
  timeline: z.string().max(5000).optional(),
  terms: z.string().max(10000).optional(),
};

export const proposalCreateDraft = defineTool({
  name: "proposal_create_draft",
  tier: "change",
  description:
    "Create a draft proposal, optionally linked to a lead. It is always created as a draft; it is not sent. Returns the new id.",
  inputSchema: z.object({
    title: z.string().min(1).max(200),
    ...proposalFields,
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.createProposal(args);
    return writeResult(r, "Could not create proposal.");
  },
});

export const proposalUpdateDraft = defineTool({
  name: "proposal_update_draft",
  tier: "change",
  description:
    "Edit a proposal that is still a draft. Fields you leave out keep their current value. Refuses proposals that were already sent. Cannot change status.",
  inputSchema: z
    .object({
      id: z.number().int().min(1),
      title: z.string().min(1).max(200).optional(),
      ...proposalFields,
    })
    .strict(),
  async handler(args, ctx) {
    const current = await ctx.deps.read.getProposal(args.id);
    if (failed(current)) return { error: "Proposal not found." };
    if (current.status !== "draft")
      return { error: "Only draft proposals can be edited." };
    const merged = mergeOver(current, args, PROPOSAL_FIELDS);
    const r = await ctx.deps.write.updateProposal({ id: args.id, ...merged });
    return writeResult(r, "Could not update proposal.");
  },
});
