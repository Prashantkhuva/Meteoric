// review_set_status: wrapper over updateReviewStatus (ctx.deps.write).
import { z } from "zod";
import { defineTool } from "../runner.js";
import { writeResult } from "../shape.js";

export const reviewSetStatus = defineTool({
  name: "review_set_status",
  tier: "change",
  description:
    "Approve, reject or reset a review: pending, approved or rejected.",
  inputSchema: z.object({
    id: z.number().int().min(1),
    status: z.enum(["pending", "approved", "rejected"]),
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.write.updateReviewStatus(args.id, args.status);
    return writeResult(r, "Could not update the review.");
  },
});
