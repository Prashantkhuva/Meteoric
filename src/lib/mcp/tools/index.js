// Registry of MCP tools.
import { auditRecent } from "./audit.js";
import { dashboardOverview } from "./dashboard.js";
import { leadsList, leadGet } from "./leads.js";
import {
  leadSearchUsage,
  leadSearchJobs,
  leadSearchJobGet,
  prospectsList,
} from "./lead-search.js";
import { proposalsList, proposalGet } from "./proposals.js";
import { invoicesList, invoiceGet } from "./invoices.js";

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
