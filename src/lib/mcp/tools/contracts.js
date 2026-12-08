// Contracts over MCP. Listing is read tier. Sending, voiding and countersigning are confirm tier: the first call
// returns a preview and a confirm_token; the handler runs only after the runner consumed the token.
// Nothing here can sign for the client.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { writeResult } from "../shape.js";

const id = z.number().int().min(1);

export const contractsList = defineTool({
  name: "contracts_list",
  tier: "read",
  description:
    "List the signing versions of one project: status, signer email, signed and countersigned times.",
  inputSchema: z.object({ project_id: id }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.listContracts(args.project_id);
    if (r?.error) return { error: "Could not load contracts." };
    return { items: r?.data ?? [] };
  },
});

export const contractSend = defineTool({
  name: "contract_send",
  tier: "confirm",
  description:
    "Send a project agreement for e-signature to the signer (defaults to the client email). Asks for confirmation first.",
  inputSchema: z.object({
    project_id: id,
    signer_email: z.string().email().max(254).optional(),
  }),
  async preview(args) {
    return {
      summary: `Send the agreement for project #${args.project_id} for e-signature to ${args.signer_email || "the client email on the project"}. A link valid for 14 days is emailed.`,
      recipient_email: args.signer_email || null,
    };
  },
  async handler(args, ctx) {
    const r = await ctx.deps.write.sendContract(
      args.project_id,
      args.signer_email ?? null,
    );
    if (!r?.ok) return { error: r?.error || "Could not send the contract." };
    return {
      success: true,
      contract_id: r.contractId,
      signer_email: r.signerEmail,
    };
  },
});

export const contractVoid = defineTool({
  name: "contract_void",
  tier: "confirm",
  description:
    "Cancel a contract that is still waiting for the client (sent or opened). Asks for confirmation first.",
  inputSchema: z.object({ id }),
  async preview(args, ctx) {
    const r = await ctx.deps.read.getContract(args.id);
    if (r?.error || !r?.data) return { error: "Contract not found." };
    if (!["sent", "viewed"].includes(r.data.status))
      return { error: `A ${r.data.status} contract cannot be cancelled.` };
    return {
      summary: `Cancel contract #${r.data.id} (version ${r.data.version}). The client's link stops working.`,
      record: { type: "contract", id: r.data.id, status: r.data.status },
    };
  },
  async handler(args, ctx) {
    const r = await ctx.deps.write.voidContract(args.id);
    return writeResult(r, "Could not cancel the contract.");
  },
});

export const contractCountersign = defineTool({
  name: "contract_countersign",
  tier: "confirm",
  description:
    "Countersign a contract the client has signed, using the saved Meteoric signature, and email the completed copy. Asks for confirmation first.",
  inputSchema: z.object({ id }),
  async preview(args, ctx) {
    const r = await ctx.deps.read.getContract(args.id);
    if (r?.error || !r?.data) return { error: "Contract not found." };
    if (r.data.status !== "signed")
      return { error: `A ${r.data.status} contract cannot be countersigned.` };
    return {
      summary: `Countersign contract #${r.data.id} for ${r.data.signer_name || r.data.signer_email} and email the completed copy.`,
      recipient_email: r.data.signer_email,
    };
  },
  async handler(args, ctx) {
    const r = await ctx.deps.write.countersignContract(args.id);
    if (!r?.ok) return { error: r?.error || "Could not countersign." };
    return { success: true };
  },
});
