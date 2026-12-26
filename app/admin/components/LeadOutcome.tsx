"use client";

// Outcome log, history, Today panel and phone warning. Notes are rendered as plain text (React escapes them).
// Nothing here blocks saving or merges leads.
import { useEffect, useMemo, useState } from "react";
import {
  logLeadActivity,
  listLeadActivities,
  getTodayLeads,
  findPossibleDuplicateLeads,
} from "../actions";
import { planFollowUp, bucketFor, validFollowUpTime, type FollowUpState } from "@/lib/lead-followup";
import { istDate, istTime } from "@/lib/ist";

export const OUTCOMES: Array<{ value: string; label: string }> = [
  { value: "contacted", label: "Contacted" },
  { value: "no_answer", label: "No answer" },
  { value: "interested", label: "Interested" },
  { value: "not_interested", label: "Not interested" },
  { value: "other", label: "Other" },
];

const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.value, o.label]));

export type OutcomeLead = {
  id: number;
  name: string | null;
  follow_up_at: string | null;
  follow_up_time: string | null;
  follow_up_status: string | null;
};

type Props = { lead: OutcomeLead; onClose: () => void; onSaved: () => void };

export function LogOutcomeModal({ lead, onClose, onSaved }: Props) {
  const [outcome, setOutcome] = useState("contacted");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"keep" | "set" | "clear">("keep");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const current: FollowUpState = {
    date: lead.follow_up_at,
    time: lead.follow_up_time,
    status: lead.follow_up_status,
  };

  const choiceError =
    mode === "set" && !date ? "Pick a new date, or choose Keep."
    : mode === "set" && time && !validFollowUpTime(time) ? "Time must be HH:MM (24-hour)."
    : null;

  const plan = useMemo(() => {
    if (mode === "set" && !date) return null;
    if (mode === "keep") return planFollowUp(current, { mode: "keep" });
    if (mode === "clear") return planFollowUp(current, { mode: "clear" });
    return planFollowUp(current, { mode: "set", date, time: time || null });
  }, [mode, date, time, lead.follow_up_at, lead.follow_up_time, lead.follow_up_status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (choiceError || busy) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("lead_id", String(lead.id));
    fd.set("outcome", outcome);
    fd.set("note", note);
    fd.set("expected_follow_up_at", lead.follow_up_at ?? "");
    if (mode === "set") {
      fd.set("next_follow_up_at", date);
      if (time) fd.set("next_follow_up_time", time);
    }
    if (mode === "clear") fd.set("clear_follow_up", "on");
    const res = (await logLeadActivity(fd)) as { success?: boolean; error?: string };
    setBusy(false);
    if (res?.error) {
      setError(res.error);
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="log-outcome-title"
         className="fixed inset-0 z-50 flex items-center justify-center bg-a-overlay-scrim p-4">
      <div className="w-full max-w-lg rounded-xl border border-a-border bg-a-card p-5 text-a-text">
        <h2 id="log-outcome-title" className="text-lg font-medium">Log outcome: {lead.name || "Lead"}</h2>

        <fieldset className="mt-4">
          <legend className="text-xs uppercase tracking-wide text-a-text-muted">Outcome</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {OUTCOMES.map((o) => (
              <label key={o.value} className="cursor-pointer rounded-md border border-a-border px-3 py-1.5 text-sm">
                <input type="radio" name="outcome" value={o.value} checked={outcome === o.value}
                       onChange={() => setOutcome(o.value)} className="mr-2" />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="mt-4 block text-xs uppercase tracking-wide text-a-text-muted">
          Note (optional, plain text, max 500)
          <textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} rows={3}
                    className="mt-1 w-full rounded-md border border-a-border bg-transparent p-2 text-sm" />
          <span className="text-xs text-a-text-muted">{note.length}/500</span>
        </label>

        <fieldset className="mt-4">
          <legend className="text-xs uppercase tracking-wide text-a-text-muted">Next follow-up</legend>
          <div className="mt-2 space-y-2 text-sm">
            <label className="block"><input type="radio" name="fu" checked={mode === "keep"} onChange={() => setMode("keep")} className="mr-2" />
              Keep the current follow-up unchanged</label>
            <label className="block"><input type="radio" name="fu" checked={mode === "set"} onChange={() => setMode("set")} className="mr-2" />
              Set a new date
              {mode === "set" && (
                <span className="ml-2 inline-flex gap-2">
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded border border-a-border bg-transparent px-2 py-1" aria-label="New follow-up date" />
                  <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded border border-a-border bg-transparent px-2 py-1" aria-label="New follow-up time (optional)" />
                </span>
              )}
            </label>
            <label className="block"><input type="radio" name="fu" checked={mode === "clear"} onChange={() => setMode("clear")} className="mr-2" />
              Clear the follow-up</label>
          </div>
        </fieldset>

        <div className="mt-4 rounded-md border border-a-border bg-a-pressed-fill p-3 text-sm" data-testid="fu-plan">
          <div className="text-xs uppercase tracking-wide text-a-text-muted">What will happen</div>
          <div className="mt-1">Now: {current.date ? `${current.date}${current.time ? " " + current.time : ""} (${current.status ?? "no status"})` : "no follow-up"}</div>
          <div className="mt-1">{plan ? plan.summary : "Choose a date to see the result."}</div>
          <div className="mt-1 text-a-text-muted">Outcome recorded: {OUTCOME_LABEL[outcome]}. History is kept; nothing is deleted.</div>
        </div>

        {choiceError && <p role="alert" className="mt-3 text-sm text-a-amber-text">{choiceError}</p>}
        {error && <p role="alert" className="mt-3 text-sm text-a-red-text">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md border border-a-border px-3 py-1.5 text-sm">Cancel</button>
          <button type="button" onClick={save} disabled={!!choiceError || busy}
                  className="rounded-md bg-a-accent px-3 py-1.5 text-sm font-medium text-a-on-accent disabled:opacity-50">
            {busy ? "Saving..." : "Save outcome"}
          </button>
        </div>
      </div>
    </div>
  );
}

// History for one lead. Plain text only. Empty for roles RLS does not allow (speaker, no-role).
export function LeadActivityHistory({ leadId }: { leadId: number }) {
  const [rows, setRows] = useState<Array<Record<string, unknown>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    listLeadActivities(leadId).then((res) => {
      if (!live) return;
      const r = res as { error?: string; activities?: Array<Record<string, unknown>> };
      if (r?.error) setErr(r.error);
      else setRows(r?.activities ?? []);
    });
    return () => { live = false; };
  }, [leadId]);

  if (err) return <p className="text-sm text-a-red-text">History could not load: {err}</p>;
  if (rows === null) return <p className="text-sm text-a-text-muted">Loading history...</p>;
  if (rows.length === 0) return <p className="text-sm text-a-text-muted">No outcomes logged yet (history is visible to admins only).</p>;

  return (
    <ul className="space-y-2 text-sm" aria-label="Outcome history">
      {rows.map((r) => {
        const outcome = String(r.outcome);
        const when = String(r.created_at ?? "").slice(0, 16).replace("T", " ");
        const prev = r.previous_follow_up_at ? `${r.previous_follow_up_at}${r.previous_follow_up_time ? " " + r.previous_follow_up_time : ""}` : "none";
        const next = r.new_follow_up_at ? `${r.new_follow_up_at}${r.new_follow_up_time ? " " + r.new_follow_up_time : ""}` : "none";
        return (
          <li key={String(r.id)} className="rounded-md border border-a-border p-2">
            <div className="text-a-text">{when} UTC · {OUTCOME_LABEL[outcome] ?? outcome}</div>
            {r.note ? <div className="mt-1 whitespace-pre-wrap break-words">{String(r.note)}</div> : null}
            <div className="mt-1 text-xs text-a-text-muted">Follow-up: {prev} → {next}</div>
          </li>
        );
      })}
    </ul>
  );
}

type TodayLead = OutcomeLead & { company: string | null; status: string | null };

// Today view. Grouped by IST: overdue, due today, rescheduled (dated today or later).
export function TodayPanel({ onLog, canLog = false }: { onLog: (lead: OutcomeLead) => void; canLog?: boolean }) {
  const [leads, setLeads] = useState<TodayLead[] | null>(null);
  const [today, setToday] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);

  function load() {
    getTodayLeads().then((res) => {
      const r = res as { error?: string; today?: string; leads?: TodayLead[] };
      if (r?.error) setErr(r.error);
      else { setLeads(r?.leads ?? []); setToday(r?.today ?? istDate(new Date())); }
    });
  }
  useEffect(load, []);
  useEffect(() => {
    window.addEventListener("leads:refresh", load);
    return () => window.removeEventListener("leads:refresh", load);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <p className="text-sm text-a-red-text">Today view could not load: {err}</p>;
  if (leads === null) return <p className="text-sm text-a-text-muted">Loading today...</p>;

  const state = (l: TodayLead): FollowUpState => ({ date: l.follow_up_at, time: l.follow_up_time, status: l.follow_up_status });
  const nowTime = istTime(new Date());
  const bucket = (l: TodayLead) => bucketFor(state(l), today, nowTime);
  const overdue = leads.filter((l) => bucket(l) === "overdue");
  const dueToday = leads.filter((l) => bucket(l) === "today");
  const rescheduled = leads.filter((l) => l.follow_up_status === "rescheduled" && bucket(l) === "upcoming");

  const group = (title: string, rows: TodayLead[]) => (
    <section className="mt-3">
      <h3 className="text-xs uppercase tracking-wide text-a-text-muted">{title} ({rows.length})</h3>
      {rows.length === 0 ? <p className="text-sm text-a-text-muted">None.</p> : (
        <ul className="mt-1 divide-y divide-a-border">
          {rows.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 truncate">{l.name || "Lead"} · {l.follow_up_at}{l.follow_up_time ? " " + l.follow_up_time : ""} · {l.follow_up_status}</span>
              {canLog && (
                <button type="button" onClick={() => onLog(l)} className="shrink-0 rounded-md border border-a-border px-2 py-1 text-xs">Log outcome</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="rounded-xl border border-a-border p-4" aria-label="Today">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-a-text">Today (IST {today})</h2>
        <button type="button" onClick={load} className="text-xs text-a-text-muted">Refresh</button>
      </div>
      {group("Overdue", overdue)}
      {group("Due today", dueToday)}
      {group("Rescheduled", rescheduled)}
    </div>
  );
}

// Warning only. Never blocks saving and never merges leads.
export function DuplicatePhoneWarning({ phone }: { phone: string }) {
  const [matches, setMatches] = useState<Array<{ id: number; name: string | null; status: string | null }>>([]);
  const [unverified, setUnverified] = useState(false);
  useEffect(() => {
    if (!phone || phone.replace(/\D/g, "").length < 7) { setMatches([]); setUnverified(false); return; }
    const t = setTimeout(() => {
      findPossibleDuplicateLeads(phone).then((res) => {
        const r = res as { matches?: typeof matches; unverified?: boolean };
        setMatches(r?.matches ?? []);
        setUnverified(!!r?.unverified);
      });
    }, 400);
    return () => clearTimeout(t);
  }, [phone]);

  if (matches.length === 0 && !unverified) return null;
  return (
    <div role="status" className="mt-1 text-xs text-a-amber-text">
      {matches.length > 0
        ? `Possible duplicate: ${matches.length} existing lead${matches.length > 1 ? "s" : ""} with this phone (${matches.map((m) => m.name || "Lead").join(", ")}). You can still save.`
        : "This number has no country code, so it cannot be checked for duplicates. You can still save."}
    </div>
  );
}
