// Pure helpers for the OAuth consent page (app/oauth/consent). No I/O.

// Same rule as the MCP endpoint: only user_roles.role === "superadmin" may connect a client.
export function consentDecision({ role } = {}) {
  return role === "superadmin" ? "allow" : "deny";
}

// The id is interpolated into the Supabase Auth URL path, so allow only a plain token charset.
export function isValidAuthorizationId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

// redirect_url comes from Supabase Auth; still refuse anything that is not an absolute http(s) URL.
export function isSafeClientRedirect(url) {
  if (typeof url !== "string" || !url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}
