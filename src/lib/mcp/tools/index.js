// Registry of MCP tools. Read tools are added in Task 11.
import { auditRecent } from "./audit.js";

export const tools = [auditRecent];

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
