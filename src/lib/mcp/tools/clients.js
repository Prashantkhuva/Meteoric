// Change-tier client tools. updateClient is a full replace, so client_update reads the client first
// and merges. Status is a separate input and goes through updateClientStatus.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, mergeOver, writeResult } from "../shape.js";

const id = z.number().int().min(1);
const CLIENT_FIELDS = ["name", "email", "phone", "company"];
const CLIENT_STATUSES = [
  "onboarding",
  "active",
  "at_risk",
  "inactive",
  "churned",
];

const contact = {
  email: z.email().max(320).or(z.literal("")).optional(),
  phone: z.string().max(20).optional(),
  company: z.string().max(200).optional(),
};

export const clientCreate = defineTool({
  name: "client_create",
  tier: "change",
  description:
    "Create a client (status starts as onboarding). Rejects a duplicate email. Returns the new id.",
  inputSchema: z.object({ name: z.string().min(1).max(200), ...contact }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.addClient(args);
    return writeResult(r, "Could not create client.");
  },
});

export const clientUpdate = defineTool({
  name: "client_update",
  tier: "change",
  description:
    "Update a client's name, email, phone or company, and/or its status. Fields you leave out keep their current value; send an empty string to clear one.",
  inputSchema: z
    .object({
      id,
      name: z.string().min(1).max(200).optional(),
      ...contact,
      status: z.enum(CLIENT_STATUSES).optional(),
    })
    .refine(
      (a) => CLIENT_FIELDS.some((k) => a[k] !== undefined) || a.status,
      "Nothing to change",
    ),
  async handler(args, ctx) {
    const { write, read } = ctx.deps;
    if (CLIENT_FIELDS.some((k) => args[k] !== undefined)) {
      const current = await read.getClient(args.id);
      if (failed(current)) return { error: "Client not found." };
      const merged = mergeOver(current, args, CLIENT_FIELDS);
      const r = await write.updateClient({ id: args.id, ...merged });
      if (failed(r)) return { error: "Could not update client." };
    }
    if (args.status === undefined) return { ok: true };
    const r = await write.updateClientStatus(args.id, args.status);
    return writeResult(r, "Could not update the client status.");
  },
});
