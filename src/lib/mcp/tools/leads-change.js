// Change-tier lead tools. Each calls one admin function through ctx.deps.write (see write-deps.ts).
// updateLead is a full replace, so lead_update reads the lead first and merges (action map note 3).
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, mergeOver, writeResult } from "../shape.js";

const id = z.number().int().min(1);
const optText = (max) => z.string().max(max).optional();

export const LEAD_FIELDS = [
  "name",
  "email",
  "phone",
  "company",
  "services",
  "budget",
  "currency",
  "details",
  "notes",
  "follow_up_at",
  "follow_up_time",
  "follow_up_note",
  "follow_up_status",
  "timeline",
  "source",
];

// Optional fields, "" clears one. Status is not here: stage changes have their own tool.
const leadFields = {
  email: z.email().max(320).or(z.literal("")).optional(),
  phone: optText(20),
  company: optText(200),
  services: optText(500),
  budget: optText(200),
  currency: optText(10),
  details: optText(5000),
  notes: optText(2000),
  follow_up_at: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .optional(),
  follow_up_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .or(z.literal(""))
    .optional(),
  follow_up_note: optText(280),
  follow_up_status: z
    .enum(["pending", "completed", "rescheduled", "skipped"])
    .or(z.literal(""))
    .optional(),
  timeline: optText(100),
  source: optText(50),
};

export const leadCreate = defineTool({
  name: "lead_create",
  tier: "change",
  description:
    "Create a lead (stage starts as inquiry). Rejects a duplicate email. Returns the new id.",
  inputSchema: z.object({ name: z.string().min(1).max(200), ...leadFields }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.addLead(args);
    return writeResult(r, "Could not create lead.");
  },
});

export const leadUpdate = defineTool({
  name: "lead_update",
  tier: "change",
  description:
    "Update fields on a lead. Fields you leave out keep their current value; send an empty string to clear one. Does not change the stage.",
  inputSchema: z.object({
    id,
    name: z.string().min(1).max(200).optional(),
    ...leadFields,
  }),
  async handler(args, ctx) {
    const current = await ctx.deps.read.getLead(args.id);
    if (failed(current)) return { error: "Lead not found." };
    const merged = mergeOver(current, args, LEAD_FIELDS);
    const r = await ctx.deps.write.updateLead({ id: args.id, ...merged });
    return writeResult(r, "Could not update lead.");
  },
});

export const LEAD_STAGES = [
  "inquiry",
  "discovery",
  "proposal",
  "in_progress",
  "completed",
  "lost",
];

export const leadChangeStage = defineTool({
  name: "lead_change_stage",
  tier: "change",
  description:
    "Move a lead to another stage: inquiry, discovery, proposal, in_progress, completed or lost.",
  inputSchema: z.object({ id, status: z.enum(LEAD_STAGES) }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.updateLeadStatus(args.id, args.status);
    return writeResult(r, "Could not change the lead stage.");
  },
});

export const leadAddNote = defineTool({
  name: "lead_add_note",
  tier: "change",
  description:
    "Add a note to a lead's activity history (logged as outcome 'other'). Does not overwrite the lead's notes field.",
  inputSchema: z.object({ id, note: z.string().trim().min(1).max(500) }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.logLeadActivity({
      lead_id: args.id,
      outcome: "other",
      note: args.note,
    });
    return writeResult(r, "Could not add the note.");
  },
});
