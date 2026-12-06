// Single-use confirm tokens for Confirm-tier MCP tools. A token binds user + tool + exact args
// and expires after 10 minutes. Only sha256(token) is stored; the raw token is returned once.
// `store` abstracts public.mcp_confirm_tokens; the route wires createSupabaseConfirmStore.
import { createHash, randomBytes } from "node:crypto";

const TTL_MS = 10 * 60 * 1000;

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

// Keys sorted at every depth, array order kept, so equal args hash equally.
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, stable(value[k])]),
    );
  }
  return value;
}

export function hashArgs(args) {
  return sha256(JSON.stringify(stable(args ?? {})));
}

export async function issueConfirm({ userId, tool, args, now, store }) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + TTL_MS).toISOString();
  await store.insert({
    token_hash: sha256(token),
    user_id: userId,
    tool,
    args_hash: hashArgs(args),
    expires_at: expiresAt,
    used_at: null,
  });
  return { token, expiresAt };
}

function fail(reason) {
  return { ok: false, reason };
}

export async function consumeConfirm({ userId, tool, args, token, now, store }) {
  if (typeof token !== "string" || !token) return fail("unknown");
  const tokenHash = sha256(token);

  const row = await store.find(tokenHash);
  if (!row) return fail("unknown");
  if (row.used_at) return fail("used");
  // Expiry uses the caller's app clock (`now`), not DB now(); matches claim's `expires_at > now`.
  if (now.getTime() >= new Date(row.expires_at).getTime()) return fail("expired");
  // Mismatch leaves the token unused so the correct call can still go through.
  if (
    row.user_id !== userId ||
    row.tool !== tool ||
    row.args_hash !== hashArgs(args)
  )
    return fail("mismatch");

  // Atomic: only one concurrent consumer wins; the loser sees "used".
  if (!(await store.claim(tokenHash, now.toISOString()))) return fail("used");
  return { ok: true };
}

// supabase: service-role client.
export function createSupabaseConfirmStore(supabase) {
  const table = () => supabase.from("mcp_confirm_tokens");
  return {
    async insert(row) {
      const { error } = await table().insert(row);
      if (error) throw new Error("Confirm token insert failed");
    },
    async find(tokenHash) {
      const { data, error } = await table()
        .select("token_hash, user_id, tool, args_hash, expires_at, used_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (error) throw new Error("Confirm token lookup failed");
      return data ?? null;
    },
    async claim(tokenHash, nowIso) {
      const { data, error } = await table()
        .update({ used_at: nowIso })
        .eq("token_hash", tokenHash)
        .is("used_at", null)
        .gt("expires_at", nowIso)
        .select("token_hash");
      if (error) throw new Error("Confirm token claim failed");
      return data?.length === 1;
    },
  };
}
