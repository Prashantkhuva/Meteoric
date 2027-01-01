"use server";

// Lead Hunter funnel actions. They run with the signed-in user's session and check the role first
// (superadmin or admin). RLS applies on top. The service-role client is NOT used: service_role has no
// grant on the prospect tables.

import { createClient } from "@/lib/supabase/server";
import { getCallerPermissions } from "@/lib/admin-permissions";
import {
  canUseFunnel,
  planStageChange,
  validateNote,
} from "@/lib/lead-hunter/funnel";

// One caller check for every action: the role must be superadmin or admin.
async function requireFunnelUser() {
  const caller = await getCallerPermissions();
  if (!caller) return { ok: false, error: "Not signed in." };
  if (!canUseFunnel(caller.role)) return { ok: false, error: "Not allowed." };
  return { ok: true };
}

export async function changeProspectStage(prospectId, targetStage) {
  const role = await requireFunnelUser();
  if (!role.ok) return role;

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  // Early, readable checks in the app. The DB function re-checks everything under a row lock.
  const { data: prospect, error: readError } = await supabase
    .from("prospects")
    .select("id, status")
    .eq("id", prospectId)
    .single();
  if (readError || !prospect)
    return { ok: false, error: "Prospect not found." };

  const plan = planStageChange({ currentStatus: prospect.status, targetStage });
  if (!plan.ok) return { ok: false, error: plan.error };

  // One call, one transaction: status update + status_change activity (draft 07, lh_change_prospect_stage).
  const { error } = await supabase.rpc("lh_change_prospect_stage", {
    p_prospect_id: prospectId,
    p_target_status: plan.newStatus,
    p_note: plan.note,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function addProspectNote(prospectId, text) {
  const role = await requireFunnelUser();
  if (!role.ok) return role;

  const check = validateNote(text);
  if (!check.ok) return { ok: false, error: check.error };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };

  const { error } = await supabase.from("prospect_activities").insert({
    prospect_id: prospectId,
    kind: "note",
    note: check.value,
    created_by: user.id,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function getProspectActivities(prospectId) {
  const role = await requireFunnelUser();
  if (!role.ok) return [];

  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("prospect_activities")
    .select("id, kind, note, created_at")
    .eq("prospect_id", prospectId)
    .order("created_at", { ascending: false })
    .limit(50);
  return data ?? [];
}
