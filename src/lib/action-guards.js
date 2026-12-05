// Pure allow/deny decisions for server actions and API routes. The caller is resolved elsewhere
// (admin-permissions.ts) and passed in, so these run under `node --test` without Next or Supabase.
// Each returns null when allowed, or { error, status } when denied. Fails closed.

const NOT_AUTHENTICATED = { error: "Not authenticated", status: 401 };
const FORBIDDEN = { error: "You don't have permission to do this", status: 403 };

// caller: { userId, role, perms } or null when there is no session.
export function denyUnlessCan(caller, permission) {
  if (!caller) return { ...NOT_AUTHENTICATED };
  if (!caller.perms?.[permission]) return { ...FORBIDDEN };
  return null;
}

// For actions that change the caller's own account only (e.g. finishing onboarding).
// A signed-in user may act on their own id; nobody may act on someone else's id through these actions.
export function denyUnlessSelf(caller, targetUserId) {
  const denied = denyUnlessCan(caller, "self_ops");
  if (denied) return denied;
  if (typeof targetUserId !== "string" || !targetUserId || caller.userId !== targetUserId) return { ...FORBIDDEN };
  return null;
}
