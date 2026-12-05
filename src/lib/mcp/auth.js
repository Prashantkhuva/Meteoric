// Auth gate for every MCP request. Pure: deps inject env, JWT verification and the role lookup,
// so tests run without network. The route wires real deps via createSupabaseAuthDeps.
// Reasons are fixed short strings: never echo the token, claims or dependency errors.

function deny(status, reason) {
  return { ok: false, status, reason };
}

export async function verifyMcpRequest(request, { env, verifyJwt, getRole }) {
  if (env?.MCP_ENABLED !== "true") return deny(503, "MCP disabled");

  const match = /^Bearer\s+(\S+)\s*$/i.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match) return deny(401, "Missing bearer token");

  let claims;
  try {
    claims = await verifyJwt(match[1]);
  } catch {
    claims = null;
  }
  if (!claims) return deny(401, "Invalid token");

  // Only OAuth-issued tokens carry client_id; a copied web/mobile session token does not.
  const clientId = claims.client_id;
  if (typeof clientId !== "string" || !clientId)
    return deny(401, "Not an OAuth token");

  const userId = claims.sub;
  if (typeof userId !== "string" || !userId)
    return deny(401, "Invalid token");

  let role;
  try {
    role = await getRole(userId);
  } catch {
    return deny(503, "Role check unavailable");
  }
  if (role !== "superadmin") return deny(403, "Forbidden");

  return { ok: true, userId, clientId };
}

function decodePayload(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

// supabase: service-role client.
export function createSupabaseAuthDeps(supabase) {
  return {
    async verifyJwt(token) {
      // getUser asks the Auth server, so a revoked session is rejected immediately (a local JWT check would not).
      const { data, error } = await supabase.auth.getUser(token);
      const user = data?.user;
      if (error || !user) return null;
      // Server already validated signature and session; decode only to read client_id and sub.
      const payload = decodePayload(token);
      if (!payload || payload.sub !== user.id) return null;
      return payload;
    },
    async getRole(userId) {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw new Error("Role lookup failed");
      return data?.role ?? null;
    },
  };
}
