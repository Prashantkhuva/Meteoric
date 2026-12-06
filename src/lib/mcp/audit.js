// Audit writer for MCP tool calls. Every call is recorded in public.mcp_audit_log with its
// arguments redacted: secret/bank keys dropped, long digit runs masked, long strings cut.
// `store` abstracts the table; the route wires createSupabaseAuditStore.

const SENSITIVE_KEY =
  /key|secret|token|password|account_number|ifsc|iban|routing_number|swift_bic|upi_id/i;
const MAX_STRING = 200;
const MAX_DEPTH = 10;

function redactString(text) {
  // Mask before truncating so a digit run cut at the boundary never leaks.
  const masked = text.replace(/\d{9,}/g, (run) => "****" + run.slice(-4));
  if (masked.length <= MAX_STRING) return masked;
  const removed = masked.length - MAX_STRING;
  return masked.slice(0, MAX_STRING) + `…[truncated ${removed} chars]`;
}

function redact(value, depth) {
  if (typeof value === "string") return redactString(value);
  if (!value || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[depth limit]";
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      SENSITIVE_KEY.test(k) ? "[redacted]" : redact(v, depth + 1),
    ]),
  );
}

export function redactArgs(args) {
  if (args === undefined || args === null) return {};
  return redact(args, 0);
}

// Never throws: an audit failure must not break the tool call. The log carries no args
// and no error text, since either could hold the data being redacted.
export async function writeAudit(entry, store) {
  const { userId, clientId, tool, tier, args, outcome, durationMs } = entry ?? {};
  try {
    await store.insert({
      user_id: userId ?? null,
      client_id: clientId ?? null,
      tool: tool ?? null,
      tier: tier ?? null,
      args_redacted: redactArgs(args),
      outcome,
      duration_ms: durationMs ?? null,
    });
  } catch {
    console.error("MCP audit write failed", { tool, outcome });
  }
}

// supabase: service-role client.
export function createSupabaseAuditStore(supabase) {
  return {
    async insert(row) {
      const { error } = await supabase.from("mcp_audit_log").insert(row);
      if (error) throw new Error("Audit insert failed");
    },
    async listRecent(userId, limit) {
      const { data, error } = await supabase
        .from("mcp_audit_log")
        .select(
          "created_at, client_id, tool, tier, outcome, duration_ms, args_redacted",
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error("Audit list failed");
      return data ?? [];
    },
  };
}
