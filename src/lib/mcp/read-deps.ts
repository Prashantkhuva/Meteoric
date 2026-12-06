// Real read dependencies for the MCP read tools: thin adapters over the existing admin functions.
// Every call runs inside leadsMobileToken so the admin actions query as the verified Bearer user (RLS applies),
// never as the service role.
import { bearerSupabase, leadsMobileToken } from "@/lib/admin-permissions";
import { getStats } from "@/lib/dashboard-stats";
import {
  getClientById,
  getInvoiceById,
  getInvoicesPaginated,
  getLeadById,
  getLeadsPaginated,
  getProposalById,
  getProposalsPaginated,
} from "../../../app/admin/actions";
import { getJob, getUsage, listJobs } from "@/lib/lead-hunter/api";
import { listProspects } from "@/lib/lead-hunter/prospects";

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
    getClient: (id: number) => asCaller(() => getClientById(id)),
    leadSearchUsage: () => asCaller(async () => getUsage(client())),
    leadSearchJobs: () => asCaller(async () => listJobs(client())),
    leadSearchJob: (id: number) => asCaller(async () => getJob(client(), id)),
    listProspects: (limit: number) =>
      asCaller(async () => listProspects(client(), limit)),
    listProposals: (params: unknown) =>
      asCaller(() => getProposalsPaginated(params)),
    getProposal: (id: number) => asCaller(() => getProposalById(id)),
    listInvoices: (params: unknown) =>
      asCaller(() => getInvoicesPaginated(params)),
    getInvoice: (id: number) => asCaller(() => getInvoiceById(id)),
  };
}
