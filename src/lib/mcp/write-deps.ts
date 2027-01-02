// Real write dependencies for the MCP change tools: thin adapters over the existing admin actions.
// Every call runs inside leadsMobileToken so the actions query as the verified Bearer user (RLS applies),
// never as the service role. The actions take FormData, so plain objects are converted the same way the
// mobile routes do (jsonToFormData); no business logic lives here.
import { bearerSupabase, leadsMobileToken } from "@/lib/admin-permissions";
import { countersignContract, createContract } from "@/lib/contracts/service";
import { createServiceClient } from "@/lib/supabase/service";
import { createJob } from "@/lib/lead-hunter/api";
import { sendWhatsapp } from "@/lib/whatsapp/client";
import {
  sendWhatsappMessage,
  type DocumentRef,
  type PreparedDocument,
  type SendInput,
} from "@/lib/whatsapp/send";
import { renderDocument } from "@/lib/documents/render";
import { storeForWhatsapp } from "@/lib/whatsapp/documents";
import { createLinearIssue, updateIssue } from "@/lib/linear";
import { jsonToFormData } from "../../../app/api/admin/_lib/helpers";
import {
  addClient,
  addLead,
  createInvoice,
  deleteClient,
  deleteInvoice,
  deleteLead,
  deleteProject,
  deleteProposal,
  deleteReview,
  markInvoiceAsPaid,
  recordInvoicePayment,
  sendCustomEmailAction,
  sendInvoice,
  sendProposal,
  createProject,
  createProposal,
  logLeadActivity,
  updateClient,
  updateClientStatus,
  updateInvoice,
  updateLead,
  updateLeadStatus,
  updateProjectStatus,
  updateProposal,
  updateReviewStatus,
} from "../../../app/admin/actions";

type Fields = Record<string, unknown>;

export function createWriteDeps(token: string) {
  const asCaller = <T>(fn: () => Promise<T>) => leadsMobileToken.run(token, fn);
  const form = (fields: Fields) => jsonToFormData(fields);
  const client = () => {
    const supabase = bearerSupabase(token);
    if (!supabase) throw new Error("Supabase not configured");
    return supabase;
  };
  const service = () => {
    const s = createServiceClient();
    if (!s) throw new Error("Service client not configured");
    return s;
  };
  // Renders the PDF as the caller (RLS applies), stores it in a private bucket and returns a 10-minute link
  // for Meta to fetch. Old stored files are pruned by storeForWhatsapp.
  const prepareDocument = async (
    doc: DocumentRef,
  ): Promise<PreparedDocument> => {
    const rendered = await renderDocument(
      client(),
      doc.type,
      doc.id,
      doc.payment ?? null,
    );
    if (!rendered.ok) return { ok: false, error: rendered.message };
    return storeForWhatsapp(service(), rendered.buffer, rendered.filename);
  };
  const contractDeps = {
    sendContract: (projectId: number, email: string | null) =>
      asCaller(async () =>
        createContract(client(), service(), projectId, email),
      ),
    voidContract: (id: number) =>
      asCaller(async () =>
        client()
          .from("contracts")
          .update({ status: "voided", updated_at: new Date().toISOString() })
          .eq("id", id)
          .in("status", ["sent", "viewed"])
          .select("id"),
      ),
    countersignContract: (id: number) =>
      asCaller(async () =>
        countersignContract(client(), service(), id, "Meteoric (MCP)"),
      ),
  };
  return {
    ...contractDeps,
    addLead: (f: Fields) => asCaller(() => addLead(form(f))),
    updateLead: (f: Fields) => asCaller(() => updateLead(form(f))),
    updateLeadStatus: (id: number, status: string) =>
      asCaller(() => updateLeadStatus(id, status)),
    logLeadActivity: (f: Fields) => asCaller(() => logLeadActivity(form(f))),
    addClient: (f: Fields) => asCaller(() => addClient(form(f))),
    updateClient: (f: Fields) => asCaller(() => updateClient(form(f))),
    updateClientStatus: (id: number, status: string) =>
      asCaller(() => updateClientStatus(id, status)),
    createProject: (f: Fields) => asCaller(() => createProject(form(f))),
    updateProjectStatus: (id: number, status: string) =>
      asCaller(() => updateProjectStatus(id, status)),
    createProposal: (f: Fields) => asCaller(() => createProposal(form(f))),
    updateProposal: (f: Fields) => asCaller(() => updateProposal(form(f))),
    createInvoice: (f: Fields) => asCaller(() => createInvoice(form(f))),
    updateInvoice: (f: Fields) => asCaller(() => updateInvoice(form(f))),
    updateReviewStatus: (id: number, status: string) =>
      asCaller(() => updateReviewStatus(id, status)),
    // Confirm-tier actions (the tools only call these after a consumed confirm token).
    sendProposal: (id: number) => asCaller(() => sendProposal(id)),
    deleteProposal: (id: number) => asCaller(() => deleteProposal(id)),
    sendInvoice: (id: number) => asCaller(() => sendInvoice(id)),
    markInvoiceAsPaid: (id: number, paidAt?: string) =>
      asCaller(() => markInvoiceAsPaid(id, paidAt)),
    recordInvoicePayment: (f: Fields) =>
      asCaller(() => recordInvoicePayment(f)),
    deleteInvoice: (id: number) => asCaller(() => deleteInvoice(id)),
    deleteLead: (id: number) => asCaller(() => deleteLead(id)),
    deleteClient: (id: number) => asCaller(() => deleteClient(id)),
    deleteProject: (id: number) => asCaller(() => deleteProject(id)),
    deleteReview: (id: number) => asCaller(() => deleteReview(id)),
    sendCustomEmail: (f: Parameters<typeof sendCustomEmailAction>[0]) =>
      asCaller(() => sendCustomEmailAction(f)),
    // Uses createJob (kill switch, plan, budget, insert), never requestLeadSearch.
    createLeadSearch: (
      input: Parameters<typeof createJob>[1],
      env: NodeJS.ProcessEnv,
    ) =>
      asCaller(async () => {
        const supabase = bearerSupabase(token);
        if (!supabase) throw new Error("Supabase not configured");
        return createJob(supabase, input, env);
      }),
    // Same send path as the admin page; the 24h window and consent rules are enforced inside it.
    sendWhatsapp: (input: SendInput, userId: string) =>
      asCaller(async () => {
        const db = client();
        const outcome = await sendWhatsappMessage(input, userId, {
          lastInboundAt: async (waId) => {
            const { data } = await db
              .from("whatsapp_messages")
              .select("created_at")
              .eq("wa_id", waId)
              .eq("direction", "inbound")
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            return data?.created_at ?? null;
          },
          insertOutbound: async (row) => {
            const { error } = await db.from("whatsapp_messages").insert(row);
            if (error) throw new Error(error.message);
          },
          send: (payload) => sendWhatsapp(payload),
          now: () => new Date(),
          prepareDocument: (doc) => prepareDocument(doc),
          template: {
            name: process.env.WHATSAPP_TEMPLATE_NAME || "hello_world",
            language: process.env.WHATSAPP_TEMPLATE_LANG || "en_US",
          },
        });
        return outcome.ok
          ? { ok: true as const }
          : { ok: false as const, error: outcome.error };
      }),
    // Linear is not behind the user's token; it needs the server-side API key.
    createLinearIssue: async (f: { title: string; description: string }) =>
      process.env.LINEAR_API_KEY
        ? createLinearIssue(f)
        : { error: "Linear not configured" },
    updateLinearIssue: async (f: { issueId: string; stateId: string }) =>
      process.env.LINEAR_API_KEY
        ? updateIssue(f)
        : { error: "Linear not configured" },
  };
}
