// dashboard_overview: the admin overview numbers. Recent lead and client rows hold outsider text, so they are wrapped.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { clientView, invoiceView, leadView } from "../shape.js";

export const dashboardOverview = defineTool({
  name: "dashboard_overview",
  tier: "read",
  description:
    "Overview numbers: lead, client, project and invoice counts, revenue, recent leads and overdue invoices.",
  inputSchema: z.object({}),
  async handler(_args, ctx) {
    const s = await ctx.deps.read.dashboardStats();
    if (!s) return { error: "Dashboard stats unavailable." };
    return {
      stats: {
        ...s,
        recentLeads: (s.recentLeads ?? []).map(leadView),
        recentClients: (s.recentClients ?? []).map(clientView),
        overdueInvoices: (s.overdueInvoices ?? []).map(invoiceView),
        recentInvoices: (s.recentInvoices ?? []).map(invoiceView),
      },
    };
  },
});
