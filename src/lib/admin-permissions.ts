import { AsyncLocalStorage } from "node:async_hooks";
import { createClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { denyUnlessCan, denyUnlessSelf } from "@/lib/action-guards";

const SUPERADMIN_EMAIL = "work.prashantkhuva@gmail.com";

const ROLE_DEFAULTS: Record<
  string,
  { view: boolean; write: boolean; send_email: boolean; manage_users: boolean }
> = {
  superadmin: { view: true, write: true, send_email: true, manage_users: true },
  admin: { view: true, write: true, send_email: true, manage_users: false },
  speaker: { view: true, write: false, send_email: false, manage_users: false },
};

type Permissions = {
  userId: string;
  role: string;
  perms: Record<string, boolean>;
};

type AuthUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, any>;
};

function resolvePermissions(user: AuthUser, roleRow: RoleRow | null): Permissions | null {
  if (!user) return null;

  const email = (user.email || "").toLowerCase();
  if (email === SUPERADMIN_EMAIL) {
    return {
      userId: user.id,
      role: "superadmin",
      perms: { view: true, write: true, send_email: true, manage_users: true, report: true, self_ops: true },
    };
  }

  // user_roles is the only source of truth. user_metadata is editable by the signed-in user, so never trust it.
  const role = roleRow?.role;
  if (!role || !ROLE_DEFAULTS[role]) {
    return {
      userId: user.id,
      role: "none",
      perms: { view: false, write: false, send_email: false, manage_users: false, report: false, self_ops: false },
    };
  }
  const base = ROLE_DEFAULTS[role];

  if (role === "superadmin") {
    return {
      userId: user.id,
      role,
      perms: { view: true, write: true, send_email: true, manage_users: true, report: true, self_ops: true },
    };
  }

  return {
    userId: user.id,
    role,
    perms: {
      view: roleRow ? roleRow.can_view_all_data !== false : base.view,
      write: base.write,
      send_email: roleRow ? roleRow.can_send_emails === true : base.send_email,
      manage_users: roleRow ? roleRow.can_manage_users === true : base.manage_users,
      report: true,
      self_ops: true,
    },
  };
}

type RoleRow = {
  role?: string;
  can_view_all_data?: boolean;
  can_send_emails?: boolean;
  can_manage_users?: boolean;
};

async function loadRoleRow(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("user_roles")
    .select("role, can_manage_users, can_view_all_data, can_send_emails")
    .eq("user_id", userId)
    .maybeSingle();
  return data || null;
}

// Set only by the mobile leads route, after authGuard verified the Bearer. Scoped to that request.
export const leadsMobileToken = new AsyncLocalStorage<string>();

export function mobileBearerToken(): string | null {
  return leadsMobileToken.getStore() ?? null;
}

// For server actions (cookie-based session). Inside the mobile leads route, the Bearer is the only identity.
export async function getCallerPermissions() {
  const token = mobileBearerToken();
  if (token) return bearerPermissions(token);
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  const user = data?.user;
  if (!user) return null;
  return resolvePermissions(user, await loadRoleRow(supabase, user.id));
}

// For API routes (Bearer-token session from authGuard).
export async function getPermissionsForAuth(auth: {
  user?: AuthUser | null;
  supabase?: SupabaseClient;
}) {
  if (!auth?.user) return null;
  if (!auth.supabase) return resolvePermissions(auth.user, null);
  return resolvePermissions(auth.user, await loadRoleRow(auth.supabase, auth.user.id));
}

// For API-route context: actions re-exported into routes run without cookies,
// but request carries Bearer token (mobile + curl). Fall back to it.
// Data client that runs as the Bearer caller, so RLS applies to that user. Never the service role.
export function bearerSupabase(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createServerClient(url, key, {
    cookies: { getAll: () => [], setAll: () => {} },
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function bearerPermissions(token: string) {
  const supabase = bearerSupabase(token);
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) return null;
  return resolvePermissions(data.user, await loadRoleRow(supabase, data.user.id));
}

async function getBearerPermissions() {
  try {
    const auth = (await headers()).get("authorization") || "";
    if (!auth.startsWith("Bearer ")) return null;
    return await bearerPermissions(auth.slice(7).trim());
  } catch {
    return null;
  }
}

// Cookie session first, then the request's Bearer token (actions re-exported into API routes). Null when neither.
async function resolveCaller(): Promise<Permissions | null> {
  let ctx: Permissions | null;
  try {
    ctx = await getCallerPermissions();
  } catch {
    ctx = null;
  }
  return ctx || (await getBearerPermissions());
}

// Returns null when allowed, { error, status } when denied. Fails closed.
export async function assertCan(permission: string) {
  return denyUnlessCan(await resolveCaller(), permission);
}

// Allowed only when the caller is targetUserId (self_ops). Same return shape as assertCan.
export async function assertSelf(targetUserId: string) {
  return denyUnlessSelf(await resolveCaller(), targetUserId);
}
