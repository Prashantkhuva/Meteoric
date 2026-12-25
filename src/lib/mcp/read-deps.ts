// Real read dependencies for the MCP read tools: thin adapters over the existing admin functions.
// Every call runs inside leadsMobileToken so the admin actions query as the verified Bearer user (RLS applies),
// never as the service role.
import {
  assertCan,
  bearerSupabase,
  leadsMobileToken,
} from "@/lib/admin-permissions";
import { fetchCalBookings } from "@/lib/cal-bookings";
import { listIssues } from "@/lib/linear";
import { getStats } from "@/lib/dashboard-stats";
import {
  getBankAccounts,
  getClientById,
  getInvoiceById,
  getInvoicesPaginated,
  getLeadById,
  getLeadDeleteImpact,
  getLeadsPaginated,
  getProjectById,
  getProposalById,
  getProposalsPaginated,
  getReviewsPaginated,
  getSentEmails,
  getUsersWithRoles,
} from "../../../app/admin/actions";
import { getJob, getUsage, listJobs } from "@/lib/lead-hunter/api";
import { listProspects } from "@/lib/lead-hunter/prospects";
import { renderDocument, type DocumentType } from "@/lib/documents/render";
import { normalizePhone } from "@/lib/phone";
import { inServiceWindow } from "@/lib/whatsapp/core";

export function createReadDeps(token: string) {
  const asCaller = <T>(fn: () => Promise<T>) => leadsMobileToken.run(token, fn);
  const client = () => {
    const supabase = bearerSupabase(token);
    if (!supabase) throw new Error("Supabase not configured");
    return supabase;
  };
  return {
    dashboardStats: () => asCaller(async () => getStats(client())),
    listLeads: (params: unknown) => asCaller(() => getLeadsPaginated(params)),
    getLead: (id: number) => asCaller(() => getLeadById(id)),
    getLeadDeleteImpact: (id: number) =>
      asCaller(() => getLeadDeleteImpact(id)),
    getClient: (id: number) => asCaller(() => getClientById(id)),
    leadSearchUsage: () => asCaller(async () => getUsage(client())),
    leadSearchJobs: () => asCaller(async () => listJobs(client())),
    leadSearchJob: (id: number) => asCaller(async () => getJob(client(), id)),
    listProspects: (limit: number) =>
      asCaller(async () => listProspects(client(), limit)),
    listProposals: (params: unknown) =>
      asCaller(() => getProposalsPaginated(params)),
    getProposal: (id: number) => asCaller(() => getProposalById(id)),
    getProject: (id: number) => asCaller(() => getProjectById(id)),
    // No getReviewById action exists; a one-row read as the caller (RLS applies).
    getReview: (id: number) =>
      asCaller(async () => {
        const { data, error } = await client()
          .from("reviews")
          .select("id, name, status")
          .eq("id", id)
          .maybeSingle();
        return error ? null : data;
      }),
    // Lowercased subset of `addresses` that is a lead or client email (case-insensitive, as the caller).
    knownEmails: (addresses: string[]) =>
      asCaller(async () => {
        const db = client();
        const escape = (a: string) => a.replace(/[\\%_]/g, "\\$&");
        const found = await Promise.all(
          addresses.flatMap((a) =>
            ["leads", "clients"].map(async (table) => {
              const { data, error } = await db
                .from(table)
                .select("id")
                .ilike("email", escape(a))
                .limit(1);
              if (error) throw new Error("Recipient lookup failed");
              return data?.length ? a.toLowerCase() : null;
            }),
          ),
        );
        return found.filter((a): a is string => a !== null);
      }),
    // Normalises a phone number and checks it belongs to a lead or client (as the caller).
    // shortcut: loads every lead/client phone and compares in JS, since stored formats vary; move to a
    // normalised phone column when the tables grow past a few thousand rows.
    whatsappRecipient: (to: string) =>
      asCaller(async () => {
        const e164 = normalizePhone(to).e164;
        if (!e164) return { error: "invalid" as const };
        const waId = e164.replace(/\D/g, "");
        const db = client();
        for (const table of ["leads", "clients"]) {
          const { data, error } = await db
            .from(table)
            .select("phone")
            .not("phone", "is", null)
            .limit(5000);
          if (error) throw new Error("Recipient lookup failed");
          if (
            (data ?? []).some(
              (r: { phone: string | null }) =>
                normalizePhone(r.phone).e164?.replace(/\D/g, "") === waId,
            )
          )
            return { waId };
        }
        return { error: "unknown" as const };
      }),
    whatsappWindow: (waId: string) =>
      asCaller(async () => {
        const { data, error } = await client()
          .from("whatsapp_messages")
          .select("created_at")
          .eq("wa_id", waId)
          .eq("direction", "inbound")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw new Error("Window lookup failed");
        return inServiceWindow(data?.created_at ?? null);
      }),
    listInvoices: (params: unknown) =>
      asCaller(() => getInvoicesPaginated(params)),
    getInvoice: (id: number) => asCaller(() => getInvoiceById(id)),
    listContracts: (projectId: number) =>
      asCaller(async () =>
        client()
          .from("contracts")
          .select(
            "id, project_id, version, status, signer_email, signed_at, countersigned_at, expires_at",
          )
          .eq("project_id", projectId)
          .order("version", { ascending: false }),
      ),
    getContract: (id: number) =>
      asCaller(async () =>
        client()
          .from("contracts")
          .select("id, project_id, version, status, signer_name, signer_email")
          .eq("id", id)
          .maybeSingle(),
      ),
    renderDocument: (type: DocumentType, id: number, payment: number | null) =>
      asCaller(async () => renderDocument(client(), type, id, payment)),
    listReviews: (params: unknown) =>
      asCaller(() => getReviewsPaginated(params as never)),
    listSentEmails: (page: number, pageSize: number, search?: string) =>
      asCaller(() => getSentEmails(page, pageSize, search)),
    listTeam: () => asCaller(() => getUsersWithRoles()),
    listBankAccounts: () => asCaller(() => getBankAccounts()),
    // Cal.com and Linear use the server-side API keys, never the caller's token. The caller still needs "view".
    listBookings: () =>
      asCaller(async () => {
        if (await assertCan("view")) return { error: "Forbidden" };
        const key = process.env.CALCOM_API_KEY;
        if (!key) return { error: "CALCOM_API_KEY not set" };
        const r = await fetchCalBookings(key);
        return r.ok
          ? { bookings: r.bookings }
          : { error: `Cal.com API error: ${r.status}` };
      }),
    listLinearIssues: (params: Parameters<typeof listIssues>[0]) =>
      asCaller(async () => {
        if (await assertCan("view")) return { error: "Forbidden" };
        if (!process.env.LINEAR_API_KEY)
          return { error: "Linear not configured" };
        return listIssues(params);
      }),
  };
}
