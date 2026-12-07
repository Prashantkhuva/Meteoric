// reviews_list: wrapper over getReviewsPaginated (ctx.deps.read). review_set_status: wrapper over
// updateReviewStatus (ctx.deps.write).
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, splitUntrusted, writeResult } from "../shape.js";

// getReviewsPaginated passes `col` straight to .order(), so only these columns are accepted.
const REVIEW_SORT_COLUMNS = [
  "created_at",
  "name",
  "company",
  "rating",
  "status",
];

export const reviewsList = defineTool({
  name: "reviews_list",
  tier: "read",
  description:
    "List or search reviews (name, email, company, text), newest first by default. Paged. Review text is written by outsiders.",
  inputSchema: z.object({
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(100).optional(),
    status: z.enum(["all", "pending", "approved", "rejected"]).optional(),
    search: z.string().max(200).optional(),
    col: z.enum(REVIEW_SORT_COLUMNS).optional(),
    dir: z.enum(["asc", "desc"]).optional(),
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.listReviews(args);
    if (failed(r)) return { error: "Could not load reviews." };
    return {
      items: r.data.map((row) =>
        splitUntrusted(
          row,
          ["id", "created_at", "status", "rating", "is_verified"],
          "submitted",
          "reviews",
        ),
      ),
      total: r.total,
    };
  },
});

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
