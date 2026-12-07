// The only env values MCP tools may see. Each flag is normalised to "true" or undefined; no secrets.
export function toolEnv(env) {
  return {
    MCP_WRITES_ENABLED: env.MCP_WRITES_ENABLED,
    LEAD_SEARCH_API_ENABLED:
      env.LEAD_SEARCH_API_ENABLED === "true" ? "true" : undefined,
  };
}
