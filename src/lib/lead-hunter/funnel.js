// Lead Hunter funnel rules for the admin page. Pure functions: no Supabase, no network.
// The stages are a view over prospects.status (Phase 1 check constraint); only DB statuses are written.

export const FUNNEL_STAGES = ["discovered", "qualified", "contacted", "replied", "won", "lost"];

export const STAGE_LABEL = {
  discovered: "Discovered",
  qualified: "Qualified",
  contacted: "Contacted",
  replied: "Replied",
  won: "Won",
  lost: "Lost",
};

// Funnel stage -> prospects.status. 'demo' has no DB status yet and is not offered.
const STAGE_TO_STATUS = {
  discovered: "new",
  qualified: "shortlisted",
  contacted: "contacted",
  replied: "replied",
  won: "won",
  lost: "lost",
};

// Read-only statuses: shown in the list and detail, never changed from the funnel.
// do_not_contact is permanent. previously_contacted and archived are history, not funnel stages.
export const READ_ONLY_STATUSES = ["do_not_contact", "duplicate", "previously_contacted", "archived"];

// Only these may be written by the admin funnel (the DB function 07 checks the same list).
export const WRITABLE_TARGET_STATUSES = Object.values(STAGE_TO_STATUS);

// Roles that may open the funnel and change it. Speakers and users without a role may not.
export const FUNNEL_ROLES = ["superadmin", "admin"];

export function canUseFunnel(role) {
  return !!role && FUNNEL_ROLES.includes(role);
}

export const NOTE_MAX_LENGTH = 500;

export function statusForStage(stage) {
  return FUNNEL_STAGES.includes(stage) ? STAGE_TO_STATUS[stage] : null;
}

export function stageForStatus(status) {
  if (!status) return null;
  for (const stage of FUNNEL_STAGES) {
    if (STAGE_TO_STATUS[stage] === status) return stage;
  }
  return null;
}

export function canChangeStage(status) {
  return !!status && !READ_ONLY_STATUSES.includes(status);
}

export function planStageChange({ currentStatus, targetStage }) {
  if (!canChangeStage(currentStatus)) {
    return { ok: false, error: "This prospect cannot be changed from the funnel." };
  }
  const newStatus = statusForStage(targetStage);
  if (!newStatus) {
    return { ok: false, error: `Unknown stage: ${targetStage}` };
  }
  if (newStatus === currentStatus) {
    return { ok: false, error: "Already at this stage." };
  }
  const from = stageForStatus(currentStatus);
  const fromLabel = from ? STAGE_LABEL[from] : currentStatus ?? "unknown";
  return {
    ok: true,
    newStatus,
    activityKind: "status_change",
    note: `Stage: ${fromLabel} -> ${STAGE_LABEL[targetStage]}`,
  };
}

export function validateNote(text) {
  const value = text.trim();
  if (!value) return { ok: false, error: "Note is empty." };
  if (value.length > NOTE_MAX_LENGTH) {
    return { ok: false, error: `Note is longer than ${NOTE_MAX_LENGTH} characters.` };
  }
  return { ok: true, value };
}

export function filterProspects(rows, filter) {
  const q = filter.query.trim().toLowerCase();
  return rows.filter((row) => {
    if (filter.stage !== "all" && stageForStatus(row.status) !== filter.stage) return false;
    if (q && !`${row.business_name} ${row.city ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function contactAvailability(row) {
  return { phone: !!row.phone, email: !!row.email };
}

export function stageCounts(rows) {
  const counts = Object.fromEntries(FUNNEL_STAGES.map((s) => [s, 0]));
  for (const row of rows) {
    const stage = stageForStatus(row.status);
    if (stage) counts[stage] += 1;
  }
  return counts;
}
