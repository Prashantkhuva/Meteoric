// Registry of MCP tools.
import { auditRecent } from "./audit.js";
import { dashboardOverview } from "./dashboard.js";
import { leadsList, leadGet } from "./leads.js";
import {
  leadCreate,
  leadUpdate,
  leadChangeStage,
  leadAddNote,
} from "./leads-change.js";
import { clientCreate, clientUpdate } from "./clients.js";
import {
  contractCountersign,
  contractSend,
  contractVoid,
  contractsList,
} from "./contracts.js";
import { documentPdf } from "./documents.js";
import { projectCreate, projectUpdateStatus } from "./projects.js";
import { reviewsList, reviewSetStatus } from "./reviews.js";
import {
  linearListIssues,
  linearCreateIssue,
  linearUpdateStatus,
} from "./linear.js";
import { bookingsListUpcoming } from "./bookings.js";
import { emailSentList } from "./sent-emails.js";
import { teamList } from "./team.js";
import { bankAccountsList } from "./bank-accounts.js";
import {
  leadSearchUsage,
  leadSearchJobs,
  leadSearchJobGet,
  prospectsList,
  leadSearchRun,
} from "./lead-search.js";
import {
  proposalSend,
  invoiceSend,
  invoiceRecordPayment,
  invoiceMarkPaid,
  emailSend,
} from "./confirm-send.js";
import { whatsappSend } from "./whatsapp.js";
import {
  proposalDelete,
  invoiceDelete,
  leadDelete,
  clientDelete,
  projectDelete,
  reviewDelete,
} from "./confirm-delete.js";
import {
  proposalsList,
  proposalGet,
  proposalCreateDraft,
  proposalUpdateDraft,
} from "./proposals.js";
import {
  invoicesList,
  invoiceGet,
  invoiceCreateDraft,
  invoiceUpdateDraft,
} from "./invoices.js";

export const tools = [
  contractsList,
  contractSend,
  contractVoid,
  contractCountersign,
  auditRecent,
  dashboardOverview,
  leadsList,
  leadGet,
  leadSearchUsage,
  leadSearchJobs,
  leadSearchJobGet,
  prospectsList,
  proposalsList,
  proposalGet,
  invoicesList,
  invoiceGet,
  documentPdf,
  reviewsList,
  bookingsListUpcoming,
  emailSentList,
  linearListIssues,
  teamList,
  bankAccountsList,
  leadCreate,
  leadUpdate,
  leadChangeStage,
  leadAddNote,
  clientCreate,
  clientUpdate,
  projectCreate,
  projectUpdateStatus,
  proposalCreateDraft,
  proposalUpdateDraft,
  invoiceCreateDraft,
  invoiceUpdateDraft,
  reviewSetStatus,
  linearCreateIssue,
  linearUpdateStatus,
  proposalSend,
  proposalDelete,
  invoiceSend,
  invoiceRecordPayment,
  invoiceMarkPaid,
  invoiceDelete,
  leadDelete,
  clientDelete,
  projectDelete,
  reviewDelete,
  emailSend,
  whatsappSend,
  leadSearchRun,
];

export function buildRegistry(list) {
  const map = new Map();
  for (const tool of list) {
    if (map.has(tool.name))
      throw new Error(`Duplicate MCP tool name: ${tool.name}`);
    map.set(tool.name, tool);
  }
  return map;
}

const registry = buildRegistry(tools);

export function getTool(name) {
  return registry.get(name) ?? null;
}
