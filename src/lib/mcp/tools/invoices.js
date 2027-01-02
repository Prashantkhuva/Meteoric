// invoices_list and invoice_get: wrappers over getInvoicesPaginated / getInvoiceById (ctx.deps.read).
// Those functions join bank_accounts(*), so the bank account is masked to the last 4 characters here.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, invoiceView, mergeOver, writeResult } from "../shape.js";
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
  description:
    "Get one invoice by id, with its recorded payments, the amount received and the balance still owed.",
  inputSchema: z.object({ id: z.number().int().min(1) }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.getInvoice(args.id);
    if (failed(r)) return { error: "Invoice not found." };
    return { invoice: invoiceView(r) };
  },
});

const INVOICE_FIELDS = [
  "client_id",
  "proposal_id",
  "bank_account_id",
  "items",
  "tax",
  "currency",
  "notes",
  "terms",
  "due_date",
];

const itemSchema = z.object({
  description: z.string().max(500),
  quantity: z.number().min(0).max(99999),
  rate: z.number().min(0).max(9999999),
});

// No status here: sending and marking paid are Confirm-tier tools.
const invoiceFields = {
  client_id: z.number().int().min(1).optional(),
  proposal_id: z.number().int().min(1).optional(),
  bank_account_id: z.number().int().min(1).optional(),
  items: z.array(itemSchema).max(200).optional(),
  tax: z.number().min(0).max(9999999).optional(),
  currency: z.string().max(10).optional(),
  notes: z.string().max(5000).optional(),
  terms: z.string().max(10000).optional(),
  due_date: z.string().max(20).optional(),
};

export const invoiceCreateDraft = defineTool({
  name: "invoice_create_draft",
  tier: "change",
  description:
    "Create a draft invoice from line items (quantity x rate). Totals and the invoice number are computed. It is always created as a draft; it is not sent. Returns the new id.",
  inputSchema: z.object(invoiceFields),
  async handler(args, ctx) {
    const r = await ctx.deps.write.createInvoice(args);
    return writeResult(r, "Could not create invoice.");
  },
});

export const invoiceUpdateDraft = defineTool({
  name: "invoice_update_draft",
  tier: "change",
  description:
    "Edit an invoice that is still a draft. Fields you leave out keep their current value. Refuses invoices that were already sent or paid. Cannot change status.",
  inputSchema: z
    .object({ id: z.number().int().min(1), ...invoiceFields })
    .strict(),
  async handler(args, ctx) {
    const current = await ctx.deps.read.getInvoice(args.id);
    if (failed(current)) return { error: "Invoice not found." };
    if (current.status !== "draft")
      return { error: "Only draft invoices can be edited." };
    const merged = mergeOver(current, args, INVOICE_FIELDS);
    const r = await ctx.deps.write.updateInvoice({ id: args.id, ...merged });
    return writeResult(r, "Could not update invoice.");
  },
});
