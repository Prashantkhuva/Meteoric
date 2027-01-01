"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { bucketFor } from "@/lib/lead-followup";
import { istDate, istTime } from "@/lib/ist";
import { formatShort } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { getLeadsBoard, updateLeadStatus } from "../actions";
import { Skeleton } from "../components/Skeleton";
import { useToast } from "../components/ToastContext";

export interface BoardLead {
  id: number;
  name?: string | null;
  company?: string | null;
  services?: string | null;
  budget?: string | null;
  status: string;
  follow_up_at?: string | null;
  follow_up_time?: string | null;
  follow_up_status?: string | null;
  ai_score?: number | null;
}

const STAGES = [
  { value: "inquiry", label: "Inquiry" },
  { value: "discovery", label: "Discovery" },
  { value: "proposal", label: "Proposal" },
  { value: "in_progress", label: "In progress" },
];
const MOVES = [
  ...STAGES,
  { value: "completed", label: "Completed" },
  { value: "lost", label: "Lost" },
];

const label = (status: string) =>
  MOVES.find((m) => m.value === status)?.label ?? status;

interface Column {
  leads: BoardLead[];
  total: number;
}

interface LeadsBoardProps {
  search: string;
  score: string;
  source: string;
  sort: string;
  canWrite: boolean;
  onView: (lead: BoardLead) => void;
}

/** Open leads by stage. A lead moves by dragging it, or with the move menu on its card. */
export function LeadsBoard({
  search,
  score,
  source,
  sort,
  canWrite,
  onView,
}: LeadsBoardProps) {
  const [columns, setColumns] = useState<Record<string, Column> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const dragged = useRef<BoardLead | null>(null);
  const requestRef = useRef(0);
  const addToast = useToast();

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const result = (await getLeadsBoard({
        search,
        score,
        source,
        sort,
      })) as { error?: string; columns?: Record<string, Column> };
      if (request !== requestRef.current) return;
      if (!result.columns)
        return setError(result.error ?? "The leads could not load.");
      setError(null);
      setColumns(result.columns);
    } catch {
      if (request === requestRef.current)
        setError("The leads could not load. Check your connection.");
    }
  }, [search, score, source, sort]);

  useEffect(() => {
    load();
    window.addEventListener("leads:refresh", load);
    return () => window.removeEventListener("leads:refresh", load);
  }, [load]);

  // Shown at once; put back if the server refuses.
  function place(lead: BoardLead, from: string, to: string) {
    setColumns((current) => {
      if (!current) return current;
      const next = { ...current };
      if (next[from])
        next[from] = {
          leads: next[from].leads.filter((l) => l.id !== lead.id),
          total: next[from].total - 1,
        };
      if (next[to])
        next[to] = {
          leads: [{ ...lead, status: to }, ...next[to].leads],
          total: next[to].total + 1,
        };
      return next;
    });
  }

  async function move(lead: BoardLead, from: string, to: string, undo = true) {
    if (from === to) return;
    requestRef.current++; // a load already on its way would bring the old stage back
    place(lead, from, to);
    const result = await updateLeadStatus(lead.id, to).catch(() => ({
      error: "The lead could not be moved. Check your connection.",
    }));
    if (result?.error) {
      place(lead, to, from);
      addToast(result.error, "error");
      return;
    }
    addToast(
      undo
        ? `${lead.name || "Lead"} moved to ${label(to)}`
        : `${lead.name || "Lead"} is back in ${label(to)}`,
      "success",
      undo
        ? { label: "Undo", onClick: () => move(lead, to, from, false) }
        : undefined,
    );
  }

  if (error)
    return (
      <p role="alert" className="py-10 text-a-red-text">
        {error}{" "}
        <button
          type="button"
          onClick={load}
          className="text-a-text underline underline-offset-4"
        >
          Try again
        </button>
      </p>
    );

  const today = istDate(new Date());
  const nowTime = istTime(new Date());

  return (
    <div className="ad-board grid gap-3 max-lg:-mx-5 max-lg:auto-cols-[min(78vw,300px)] max-lg:grid-flow-col max-lg:snap-x max-lg:scroll-px-5 max-lg:overflow-x-auto max-lg:px-5 lg:grid-cols-4">
      {STAGES.map((stage) => {
        const column = columns?.[stage.value];
        return (
          <section
            key={stage.value}
            aria-label={stage.label}
            className="ad-col min-h-[420px] min-w-0 snap-start px-2.5 pb-2.5 pt-7"
            data-over={over === stage.value}
            onDragOver={(e) => {
              if (!dragged.current) return;
              e.preventDefault();
              setOver(stage.value);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const lead = dragged.current;
              dragged.current = null;
              if (lead) move(lead, lead.status, stage.value);
            }}
          >
            <h2 className="text-center text-lg font-medium">{stage.label}</h2>
            <p className="mb-4 h-6 text-center text-sm text-a-text-muted">
              {column &&
                (column.total === 0
                  ? "Nothing here"
                  : column.total > column.leads.length
                    ? `First ${column.leads.length} of ${column.total}`
                    : `${column.total} ${column.total === 1 ? "lead" : "leads"}`)}
            </p>
            <div className="space-y-2">
              {!column &&
                [0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[104px] rounded-[20px]" />
                ))}
              {column?.leads.map((lead) => {
                const due = bucketFor(
                  {
                    date: lead.follow_up_at ?? null,
                    time: lead.follow_up_time ?? null,
                    status: lead.follow_up_status ?? null,
                  },
                  today,
                  nowTime,
                );
                return (
                  <article
                    key={lead.id}
                    draggable={canWrite}
                    onDragStart={(e) => {
                      dragged.current = lead;
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", lead.name || "");
                    }}
                    onDragEnd={() => {
                      dragged.current = null;
                      setOver(null);
                    }}
                    className={cn(
                      "relative rounded-[20px] bg-a-card p-4 transition-[background-color,scale] hover:bg-a-overlay",
                      canWrite && "lg:cursor-grab lg:active:scale-[0.98]",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onView(lead)}
                      className="block w-full pr-7 text-left font-medium before:absolute before:inset-0 before:rounded-[20px]"
                    >
                      <span className="block truncate">
                        {lead.name || lead.company || "Lead"}
                      </span>
                    </button>
                    <p className="truncate text-sm text-a-text-muted">
                      {[lead.services, lead.budget]
                        .filter(Boolean)
                        .join(", ") ||
                        lead.company ||
                        "No details yet"}
                    </p>
                    <p className="mt-3 flex justify-between gap-2 text-sm">
                      <span
                        className={
                          due === "overdue"
                            ? "text-a-red-text"
                            : due === "today"
                              ? "text-a-amber-text"
                              : "text-a-text-faint"
                        }
                      >
                        {due === "overdue"
                          ? "Follow-up late"
                          : due === "today"
                            ? "Follow up today"
                            : due === "upcoming"
                              ? `Follow up ${formatShort(lead.follow_up_at)}`
                              : "No follow-up"}
                      </span>
                      {lead.ai_score != null && (
                        <span
                          className="text-a-text-faint"
                          title="Score out of 100"
                        >
                          {lead.ai_score}
                        </span>
                      )}
                    </p>
                    {canWrite && (
                      <span className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full text-a-text-faint hover:text-a-text focus-within:outline-2 focus-within:outline-a-accent">
                        <ArrowRightLeft size={15} aria-hidden="true" />
                        <select
                          aria-label={`Move ${lead.name || "lead"} to`}
                          value={stage.value}
                          onChange={(e) =>
                            move(lead, stage.value, e.target.value)
                          }
                          className="absolute inset-0 cursor-pointer appearance-none opacity-0"
                        >
                          {MOVES.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </span>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
