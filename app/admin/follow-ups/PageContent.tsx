"use client";

import { useCallback, useEffect, useState } from "react";
import { getFollowUpWindow, getOutcomeAccess } from "../actions";
import { LogOutcomeModal, type OutcomeLead } from "../components/LeadOutcome";
import { bucketFor, type FollowUpState } from "@/lib/lead-followup";

type Row = OutcomeLead & { company: string | null; status: string | null };
type Result = {
  error?: string;
  success?: boolean;
  today?: string;
  until?: string;
  nowTime?: string;
  leads?: Row[];
};

const state = (l: Row): FollowUpState => ({
  date: l.follow_up_at,
  time: l.follow_up_time,
  status: l.follow_up_status,
});

export default function FollowUpsPage() {
  const [res, setRes] = useState<Result | null>(null);
  const [canLog, setCanLog] = useState(false);
  const [active, setActive] = useState<OutcomeLead | null>(null);

  const load = useCallback(() => {
    getFollowUpWindow(7).then((r) => setRes(r as Result));
  }, []);

  useEffect(() => {
    load();
    getOutcomeAccess().then((a) => setCanLog(!!a.canLog));
  }, [load]);

  if (!res)
    return <p className="text-sm text-a-text-muted">Loading follow-ups...</p>;
  if (res.error)
    return (
      <p className="text-sm text-a-red-text">
        Follow-ups could not load: {res.error}
      </p>
    );

  const today = res.today ?? "";
  const rows = res.leads ?? [];
  const bucket = (l: Row) => bucketFor(state(l), today, res.nowTime);
  const groups: [string, Row[]][] = [
    ["Overdue", rows.filter((l) => bucket(l) === "overdue")],
    ["Due today", rows.filter((l) => bucket(l) === "today")],
    ["Next 7 days", rows.filter((l) => bucket(l) === "upcoming")],
  ];

  return (
    <div className="space-y-6 p-4">
      <h1 className="text-lg font-medium text-a-text">Follow-ups</h1>
      <p className="text-xs text-a-text-muted">
        IST today {today}, window to {res.until}
      </p>
      {groups.map(([title, list]) => (
        <section
          key={title}
          className="rounded-xl border border-a-border p-4"
          aria-label={title}
        >
          <h2 className="mb-2 text-sm font-medium text-a-text">
            {title} ({list.length})
          </h2>
          {list.length === 0 ? (
            <p className="text-sm text-a-text-muted">None.</p>
          ) : (
            <ul className="divide-y divide-a-border">
              {list.map((l) => (
                <li
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  <span className="text-a-text">
                    {l.name || "Lead"}
                    {l.company ? (
                      <span className="text-a-text-muted"> · {l.company}</span>
                    ) : null}
                    <span className="ml-2 text-a-text-muted">
                      {l.follow_up_at} {l.follow_up_time ?? ""} ·{" "}
                      {l.follow_up_status ?? "no status"}
                    </span>
                  </span>
                  {canLog && (
                    <button
                      type="button"
                      onClick={() => setActive(l)}
                      className="rounded-md border border-a-border px-2 py-1 text-xs text-a-text hover:bg-a-pressed-fill"
                    >
                      Log outcome
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {active && (
        <LogOutcomeModal
          lead={active}
          onClose={() => setActive(null)}
          onSaved={() => {
            setActive(null);
            load();
          }}
        />
      )}
    </div>
  );
}
