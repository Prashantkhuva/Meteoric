// document_pdf: one admin document as a PDF (base64). Wraps renderDocument (ctx.deps.read), the same renderer as
// GET /api/documents/{type}/{id}. Read tier: nothing is sent or changed.
import { z } from "zod";
import { defineTool } from "../runner.js";

export const documentPdf = defineTool({
  name: "document_pdf",
  tier: "read",
  description:
    "Render a PDF for one document. type: invoice, receipt (invoice id; latest payment, or pass payment id), " +
    "proposal (proposal id), agreement, welcome, acceptance (project id). Returns base64 PDF content.",
  inputSchema: z.object({
    type: z.enum([
      "invoice",
      "receipt",
      "proposal",
      "agreement",
      "welcome",
      "acceptance",
    ]),
    id: z.number().int().min(1),
    payment: z.number().int().min(1).optional(),
  }),
  async handler(args, ctx) {
    const r = await ctx.deps.read.renderDocument(
      args.type,
      args.id,
      args.payment ?? null,
    );
    if (!r || r.ok !== true || !Buffer.isBuffer(r.buffer)) {
      return { error: r?.message || "Could not generate document." };
    }
    return {
      filename: r.filename,
      mime: "application/pdf",
      base64: r.buffer.toString("base64"),
    };
  },
});
