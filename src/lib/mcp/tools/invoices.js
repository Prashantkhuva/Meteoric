// invoices_list and invoice_get: wrappers over getInvoicesPaginated / getInvoiceById (ctx.deps.read).
// Those functions join bank_accounts(*), so the bank account is masked to the last 4 characters here.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, invoiceView } from "../shape.js";
import { paginationInput } from "./leads.js";

export const invoicesList = defineTool({
  name: "invoices_list",
  tier: "read",
  description: "List or search invoices by number or client name. Paged.",
  inputSchema: z.object(paginationInput),
  async handler(args, ctx) {
    const r = await ctx.deps.read.listInvoices(args);
    if (failed(r)) return { error: "Could not load invoices." };
    return { items: r.data.map(invoiceView), total: r.total };
  },
});

export const invoiceGet = defineTool({
  name: "invoice_get",
  tier: "read",
  description: "Get one invoice by id.",
  inputSchema: z.object({ id: z.number().int().min(1) }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.getInvoice(args.id);
    if (failed(r)) return { error: "Invoice not found." };
    return { invoice: invoiceView(r) };
  },
});
