// Confirm-tier delete tools. Each preview reads the record and states exactly what will be removed;
// the handler calls the one mapped delete action after the runner consumed the confirm token.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { deleteSummary, failed, writeResult } from "../shape.js";
import { untrusted } from "../untrusted.js";

// read: ctx.deps.read getter. write: ctx.deps.write delete. describe(row, extra) -> { what, record }.
// extra: optional ctx.deps.read getter (same id) for related data the preview must show; a failed read blocks the preview.
function deleteTool({ name, label, read, extra, write, describe }) {
  return defineTool({
    name,
    tier: "confirm",
    description: `Permanently delete a ${label} by id. Cannot be undone. Asks for confirmation first: the first call returns a preview and a confirm_token, repeat the call with the token to delete.`,
    inputSchema: z.object({ id: z.number().int().min(1) }),
    async preview(args, ctx) {
      const row = await ctx.deps.read[read](args.id);
      if (failed(row)) return { error: `The ${label} was not found.` };
      const more = extra ? await ctx.deps.read[extra](args.id) : undefined;
      if (extra && failed(more))
        return { error: `Could not check what the ${label} is linked to.` };
      const { what, record } = describe(row, more);
      return {
        summary: deleteSummary(what),
        record: { type: label, id: row.id, ...record },
        irreversible: true,
      };
    },
    async handler(args, ctx) {
      const r = await ctx.deps.write[write](args.id);
      return writeResult(r, `Could not delete the ${label}.`);
    },
  });
}

export const proposalDelete = deleteTool({
  name: "proposal_delete",
  label: "proposal",
  read: "getProposal",
  write: "deleteProposal",
  describe: (p) => ({
    what: `proposal #${p.id} "${p.title}"`,
    record: {
      title: p.title,
      lead_name: untrusted(p.lead?.name, "proposals.lead"),
    },
  }),
});

export const invoiceDelete = deleteTool({
  name: "invoice_delete",
  label: "invoice",
  read: "getInvoice",
  write: "deleteInvoice",
  describe: (i) => ({
    what: `invoice ${i.invoice_number} (#${i.id}) for ${i.currency || "INR"} ${Number(i.total ?? 0)}`,
    record: {
      invoice_number: i.invoice_number,
      client_name: untrusted(i.client?.name, "invoices.client"),
      amount: { total: Number(i.total ?? 0), currency: i.currency || "INR" },
    },
  }),
});

export const leadDelete = deleteTool({
  name: "lead_delete",
  label: "lead",
  read: "getLead",
  extra: "getLeadDeleteImpact",
  write: "deleteLead",
  describe: (l, i) => ({
    what: `lead #${l.id}. Also deletes ${i.activities} activities, unlinks ${i.sentEmails} sent emails and ${i.proposals} proposal${i.proposals === 1 ? "" : "s"} (they are kept)`,
    record: {
      name: untrusted(l.name, "leads"),
      links: {
        activities_deleted: i.activities,
        sent_emails_unlinked: i.sentEmails,
        proposals_unlinked: i.proposals,
      },
    },
  }),
});

export const clientDelete = deleteTool({
  name: "client_delete",
  label: "client",
  read: "getClient",
  write: "deleteClient",
  describe: (c) => ({
    what: `client #${c.id}`,
    record: { name: untrusted(c.name, "clients") },
  }),
});

export const projectDelete = deleteTool({
  name: "project_delete",
  label: "project",
  read: "getProject",
  write: "deleteProject",
  describe: (p) => ({
    what: `project #${p.id} "${p.name}"`,
    record: { name: p.name },
  }),
});

export const reviewDelete = deleteTool({
  name: "review_delete",
  label: "review",
  read: "getReview",
  write: "deleteReview",
  describe: (r) => ({
    what: `review #${r.id}`,
    record: { name: untrusted(r.name, "reviews") },
  }),
});
