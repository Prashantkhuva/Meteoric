// Renders one admin document PDF from rows read through the given data client (RLS applies to that client).
// Shared by GET /api/documents/{type}/{id} and the MCP document_pdf tool.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  generateInvoicePdf,
  generateProjectDocPdf,
  generateProposalPdf,
  generateReceiptPdf,
  type ProjectDocType,
} from "@/lib/pdf/generate";
import { PAYMENTS_SELECT } from "@/lib/invoice-balance";
import { receiptNumber } from "@/lib/pdf/ReceiptPDF";

export const DOCUMENT_TYPES = [
  "invoice",
  "receipt",
  "proposal",
  "agreement",
  "welcome",
  "acceptance",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export type RenderResult =
  | { ok: true; buffer: Buffer; filename: string }
  | { ok: false; status: number; message: string };

const PROJECT_LABEL: Record<ProjectDocType, string> = {
  agreement: "Agreement",
  welcome: "Welcome",
  acceptance: "Acceptance",
};

export async function renderDocument(
  supabase: SupabaseClient,
  type: DocumentType,
  id: number,
  payment?: number | null,
): Promise<RenderResult> {
  const notFound = { ok: false as const, status: 404, message: "Not found" };

  if (type === "proposal") {
    const { data: proposal, error } = await supabase
      .from("proposals")
      .select("*, lead:leads(*)")
      .eq("id", id)
      .single();
    if (error || !proposal) return notFound;
    const buffer = await generateProposalPdf(proposal, proposal.lead);
    return { ok: true, buffer, filename: `Proposal-${proposal.title}.pdf` };
  }

  if (type === "invoice" || type === "receipt") {
    const { data: invoice, error } = await supabase
      .from("invoices")
      .select(
        `*, client:clients(name, email, company), bank_account:bank_accounts(*), project:projects(name), ${PAYMENTS_SELECT}`,
      )
      .eq("id", id)
      .single();
    if (error || !invoice) return notFound;

    if (type === "invoice") {
      const buffer = await generateInvoicePdf(
        invoice,
        invoice.client,
        invoice.currency || "USD",
      );
      return {
        ok: true,
        buffer,
        filename: `Invoice-${invoice.invoice_number}.pdf`,
      };
    }

    const { data: payments, error: payErr } = await supabase
      .from("invoice_payments")
      .select("id, amount, paid_at, method, note")
      .eq("invoice_id", id)
      .order("paid_at", { ascending: true })
      .order("id", { ascending: true });
    if (payErr)
      return { ok: false, status: 500, message: "Could not load payments" };
    if (!payments?.length) {
      return {
        ok: false,
        status: 404,
        message: "No payments recorded for this invoice",
      };
    }

    const idx = payment
      ? payments.findIndex((p) => p.id === payment)
      : payments.length - 1;
    if (idx < 0)
      return { ok: false, status: 404, message: "Payment not found" };
    const row = payments[idx];
    const receivedToDate = payments
      .slice(0, idx + 1)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const buffer = await generateReceiptPdf({
      invoice,
      client: invoice.client,
      payment: row,
      receivedToDate,
      projectName: invoice.project?.name ?? null,
    });
    return {
      ok: true,
      buffer,
      filename: `Receipt-${receiptNumber(row.id)}.pdf`,
    };
  }

  const { data: project, error } = await supabase
    .from("projects")
    .select(
      "id, name, description, services, start_date, deadline, client:clients(name, email, company)",
    )
    .eq("id", id)
    .single();
  if (error || !project) return notFound;

  let invoiceNumbers: string[] = [];
  if (type === "acceptance") {
    const { data: invs } = await supabase
      .from("invoices")
      .select("invoice_number")
      .eq("project_id", id);
    invoiceNumbers = (invs || []).map((i) => i.invoice_number).filter(Boolean);
  }
  const client = Array.isArray(project.client)
    ? project.client[0]
    : project.client;
  const buffer = await generateProjectDocPdf(
    type,
    project,
    client,
    invoiceNumbers,
  );
  return {
    ok: true,
    buffer,
    filename: `${PROJECT_LABEL[type]}-${project.name}.pdf`,
  };
}
