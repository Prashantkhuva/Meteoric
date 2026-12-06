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
import { projectCreate, projectUpdateStatus } from "./projects.js";
import { reviewSetStatus } from "./reviews.js";
import { linearCreateIssue, linearUpdateStatus } from "./linear.js";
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
  invoiceMarkPaid,
  emailSend,
} from "./confirm-send.js";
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
  invoiceMarkPaid,
  invoiceDelete,
  leadDelete,
  clientDelete,
  projectDelete,
  reviewDelete,
  emailSend,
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
