"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAuthDeps } from "@/lib/mcp/auth";
import {
  consentDecision,
  isSafeClientRedirect,
  isValidAuthorizationId,
} from "@/lib/mcp/consent";

// Server actions are public endpoints: re-verify the cookie session on every call, never trust the form.
async function requireConsentUser() {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  if (!data?.user) return null;
  return { supabase, user: data.user };
}

function readAuthorizationId(formData: FormData) {
  const id = formData.get("authorization_id");
  return isValidAuthorizationId(id) ? (id as string) : null;
}

function backToConsent(id: string | null): never {
  redirect(id ? `/oauth/consent?authorization_id=${encodeURIComponent(id)}&error=1` : "/oauth/consent");
}

export async function approveConsent(formData: FormData) {
  const ctx = await requireConsentUser();
  const id = readAuthorizationId(formData);
  if (!ctx || !id) backToConsent(id);

  let role = null;
  try {
    role = await createSupabaseAuthDeps(ctx.supabase).getRole(ctx.user.id);
  } catch {
    role = null;
  }
  if (consentDecision({ role }) !== "allow") backToConsent(id);

  let target: string | null = null;
  try {
    const { data, error } = await ctx.supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true });
    if (!error && isSafeClientRedirect(data?.redirect_url)) target = data!.redirect_url;
  } catch {
    target = null;
  }
  // redirect() throws, so it stays outside the try blocks.
  if (!target) backToConsent(id);
  redirect(target);
}

export async function denyConsent(formData: FormData) {
  const ctx = await requireConsentUser();
  const id = readAuthorizationId(formData);
  if (!ctx || !id) backToConsent(id);

  let target: string | null = null;
  try {
    const { data, error } = await ctx.supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (!error && isSafeClientRedirect(data?.redirect_url)) target = data!.redirect_url;
  } catch {
    target = null;
  }
  if (!target) backToConsent(id);
  redirect(target);
}
