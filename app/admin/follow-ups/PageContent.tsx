"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { initials } from "@/lib/client-color";
import { bucketFor, type Bucket } from "@/lib/lead-followup";
import { formatShort } from "@/lib/supabase/admin";
import { getFollowUpWindow, getOutcomeAccess } from "../actions";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { LogOutcomeModal, type OutcomeLead } from "../components/LeadOutcome";
import { PageHeader } from "../components/PageHeader";
import { Mark } from "../components/Row";
import { ListSkeleton } from "../components/Skeleton";

type Row = OutcomeLead & { company: string | null; status: string | null };
type Result = {
  error?: string;
  today?: string;
  nowTime?: string;
  leads?: Row[];
};

const GROUPS: { bucket: Bucket; title: string; color: string }[] = [
  { bucket: "overdue", title: "Late", color: "text-a-red-text" },
  { bucket: "today", title: "Today", color: "text-a-amber-text" },
  { bucket: "upcoming", title: "Next 7 days", color: "text-a-text-muted" },
];

export default function FollowUpsPage() {
  const [res, setRes] = useState<Result | null>(null);
  const [canLog, setCanLog] = useState(false);
  const [active, setActive] = useState<OutcomeLead | null>(null);

  const load = useCallback(() => {
    getFollowUpWindow(7).then(
      (r) => setRes(r as Result),
      () => setRes({ error: "Check your connection." }),
    );
  }, []);

  useEffect(() => {
    load();
    getOutcomeAccess().then(
      (a) => setCanLog(!!a.canLog),
      () => {}, // without an answer the button stays hidden
    );
  }, [load]);

  if (!res) return <ListSkeleton />;

  const rows = res.leads ?? [];
  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader title="Follow-ups" />
      {res.error ? (
        <div role="alert">
          <p className="mb-4 text-a-red-text">
            Follow-ups could not load. {res.error}
          </p>
          <Button variant="secondary" onClick={load}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Nobody to follow up"
          hint="Set a follow-up date on a lead and it shows up here."
        />
      ) : (
        <div className="max-w-[860px] space-y-11">
          {GROUPS.map(({ bucket, title, color }) => {
            const list = rows.filter(
              (l) =>
                bucketFor(
                  {
                    date: l.follow_up_at,
                    time: l.follow_up_time,
                    status: l.follow_up_status,
                  },
                  res.today ?? "",
                  res.nowTime,
                ) === bucket,
            );
            if (!list.length) return null;
            return (
              <section key={bucket} aria-label={title}>
                <h2 className={`mb-1 text-lg font-medium ${color}`}>
                  {title}, {list.length}
                </h2>
                <ul>
                  {list.map((l) => (
                    <li
                      key={l.id}
                      className="flex items-center gap-3.5 border-b border-a-border py-3.5 last:border-0"
                    >
                      <Mark>{initials(l.name)}</Mark>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/admin/leads?id=${l.id}`}
                          className="block truncate font-medium underline-offset-4 hover:underline"
                        >
                          {l.name || "Lead"}
                        </Link>
                        <p className="truncate text-sm text-a-text-muted">
                          {[
                            l.follow_up_at === res.today
                              ? "today"
                              : formatShort(l.follow_up_at),
                            l.follow_up_time?.slice(0, 5),
                            l.company,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      </div>
                      {canLog && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setActive(l)}
                        >
                          Log outcome
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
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
