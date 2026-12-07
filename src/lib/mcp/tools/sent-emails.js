// email_sent_list: wrapper over getSentEmails(page, pageSize, search?) (ctx.deps.read.listSentEmails).
// Subject, body and recipients are untrusted: they quote lead and client text.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, splitUntrusted } from "../shape.js";

export const emailSentList = defineTool({
  name: "email_sent_list",
  tier: "read",
  description:
    "List emails sent from the admin, newest first. Search matches subject, from and recipients. Paged. A lookup failure reads as an empty list, not an error.",
  inputSchema: z.object({
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(50).optional(),
    search: z.string().max(200).optional(),
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.listSentEmails(
      args.page ?? 1,
      args.pageSize ?? 15,
      args.search,
    );
    if (failed(r)) return { error: "Could not load sent emails." };
    return {
      items: r.data.map((row) =>
        splitUntrusted(
          row,
          ["id", "created_at", "status", "lead_id", "client_id"],
          "email",
          "sent_emails",
        ),
      ),
      total: r.total,
    };
  },
});
