// audit_recent: lets the owner ask "what did you do today". Returns only the caller's own
// audit rows; stored args are wrapped as untrusted since they echo client-supplied input.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { untrusted } from "../untrusted.js";

export const auditRecent = defineTool({
  name: "audit_recent",
  tier: "read",
  description:
    "List recent MCP tool calls made with your account, newest first.",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(50).optional(),
  }),
  async handler(args, ctx) {
    const limit = Math.min(50, Math.max(1, Math.trunc(args.limit ?? 20)));
    const rows = await ctx.deps.auditStore.listRecent(ctx.userId, limit);
    return {
      entries: rows.map((r) => ({
        created_at: r.created_at,
        client_id: r.client_id,
        tool: r.tool,
        tier: r.tier,
        outcome: r.outcome,
        duration_ms: r.duration_ms,
        args: untrusted(r.args_redacted, "mcp_audit_log.args_redacted"),
      })),
    };
  },
});
