import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getPermissionsForAuth } from "@/lib/admin-permissions";
import { authGuard, denyUnless, fail } from "../../../admin/_lib/helpers";
import {
  generateInvoicePdf,
  generateProposalPdf,
  generateProjectDocPdf,
  generateReceiptPdf,
  type ProjectDocType,
} from "@/lib/pdf/generate";
import { receiptNumber } from "@/lib/pdf/ReceiptPDF";

// Admin documents as PDF: invoice, receipt (by invoice id, ?payment= optional), proposal (by proposal id),
// agreement, welcome, acceptance (by project id).
// Auth: Bearer token (mobile) or the admin web session cookie. Data reads run as that user, so RLS applies.
const PROJECT_DOCS = ["agreement", "welcome", "acceptance"] as const;
const TYPES = ["invoice", "receipt", "proposal", ...PROJECT_DOCS] as const;

async function caller(
  request: NextRequest,
): Promise<{ supabase: SupabaseClient } | { denied: Response }> {
  if (request.headers.get("authorization")) {
    const auth = await authGuard(request);
    const denied = await denyUnless(auth, "view");
    if (denied || !auth) return { denied: denied ?? fail("Unauthorized", 401) };
    return { supabase: auth.supabase as unknown as SupabaseClient };
  }
  const supabase = await createClient();
  if (!supabase) return { denied: fail("Service unavailable", 500) };
  const { data } = await supabase.auth.getUser();
  const ctx = data?.user
    ? await getPermissionsForAuth({ user: data.user, supabase }).catch(
        () => null,
      )
    : null;
  if (!ctx?.perms) return { denied: fail("Unauthorized", 401) };
  if (!ctx.perms.view)
    return { denied: fail("You don't have permission to do this", 403) };
  return { supabase: supabase as unknown as SupabaseClient };
}

function pdf(buffer: Buffer, filename: string): Response {
  return new Response(buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename.replace(/[^\w.-]/g, "-")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string; id: string }> },
) {
  const { type, id } = await params;
  if (!(TYPES as readonly string[]).includes(type))
    return fail("Invalid document type", 400);
  if (!/^\d+$/.test(id)) return fail("Invalid id", 400);

  const who = await caller(request);
  if ("denied" in who) return who.denied;
  const { supabase } = who;

  try {
    if (type === "proposal") {
      const { data: proposal, error } = await supabase
        .from("proposals")
        .select("*, lead:leads(*)")
        .eq("id", id)
        .single();
      if (error || !proposal) return fail("Not found", 404);
      const buf = await generateProposalPdf(proposal, proposal.lead);
      return pdf(buf, `Proposal-${proposal.title}.pdf`);
    }

    if (type === "invoice" || type === "receipt") {
      const { data: invoice, error } = await supabase
        .from("invoices")
        .select(
          "*, client:clients(name, email, company), bank_account:bank_accounts(*), project:projects(name)",
        )
        .eq("id", id)
        .single();
      if (error || !invoice) return fail("Not found", 404);

      if (type === "invoice") {
        const previewUrl = invoice.share_token
          ? `${request.nextUrl.origin}/preview/invoice/${id}?token=${invoice.share_token}`
          : undefined;
        const buf = await generateInvoicePdf(
          invoice,
          invoice.client,
          invoice.currency || "USD",
          previewUrl,
        );
        return pdf(buf, `Invoice-${invoice.invoice_number}.pdf`);
      }

      const { data: payments, error: payErr } = await supabase
        .from("invoice_payments")
        .select("id, amount, paid_at, method, note")
        .eq("invoice_id", id)
        .order("paid_at", { ascending: true })
        .order("id", { ascending: true });
      if (payErr) return fail("Could not load payments", 500);
      if (!payments?.length)
        return fail("No payments recorded for this invoice", 404);

      const wanted = request.nextUrl.searchParams.get("payment");
      const idx = wanted
        ? payments.findIndex((p) => String(p.id) === wanted)
        : payments.length - 1;
      if (idx < 0) return fail("Payment not found", 404);
      const payment = payments[idx];
      const receivedToDate = payments
        .slice(0, idx + 1)
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      const buf = await generateReceiptPdf({
        invoice,
        client: invoice.client,
        payment,
        receivedToDate,
        projectName: invoice.project?.name ?? null,
      });
      return pdf(buf, `Receipt-${receiptNumber(payment.id)}.pdf`);
    }

    const { data: project, error } = await supabase
      .from("projects")
      .select(
        "id, name, description, services, start_date, deadline, client:clients(name, email, company)",
      )
      .eq("id", id)
      .single();
    if (error || !project) return fail("Not found", 404);

    let invoiceNumbers: string[] = [];
    if (type === "acceptance") {
      const { data: invs } = await supabase
        .from("invoices")
        .select("invoice_number")
        .eq("project_id", id);
      invoiceNumbers = (invs || [])
        .map((i) => i.invoice_number)
        .filter(Boolean);
    }
    const client = Array.isArray(project.client)
      ? project.client[0]
      : project.client;
    const buf = await generateProjectDocPdf(
      type as ProjectDocType,
      project,
      client,
      invoiceNumbers,
    );
    const label = {
      agreement: "Agreement",
      welcome: "Welcome",
      acceptance: "Acceptance",
    }[type as ProjectDocType];
    return pdf(buf, `${label}-${project.name}.pdf`);
  } catch (err) {
    console.error("[documents] render failed", type, id, err);
    return fail("Could not generate document", 500);
  }
}
