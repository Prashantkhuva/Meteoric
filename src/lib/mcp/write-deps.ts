// Real write dependencies for the MCP change tools: thin adapters over the existing admin actions.
// Every call runs inside leadsMobileToken so the actions query as the verified Bearer user (RLS applies),
// never as the service role. The actions take FormData, so plain objects are converted the same way the
// mobile routes do (jsonToFormData); no business logic lives here.
import { leadsMobileToken } from "@/lib/admin-permissions";
import { createLinearIssue, updateIssue } from "@/lib/linear";
import { jsonToFormData } from "../../../app/api/admin/_lib/helpers";
import {
  addClient,
  addLead,
  createInvoice,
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
  return {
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
