"use client";

import { useMemo, useState, useTransition } from "react";
import {
  FUNNEL_STAGES,
  NOTE_MAX_LENGTH,
  STAGE_LABEL,
  canChangeStage,
  contactAvailability,
  filterProspects,
  stageCounts,
  stageForStatus,
  statusForStage,
} from "@/lib/lead-hunter/funnel";
import {
  addProspectNote,
  changeProspectStage,
  getProspectActivities,
} from "./actions";
import { formatDate } from "@/lib/supabase/admin";
import { initials } from "@/lib/client-color";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { Labelled, inputClass } from "../components/FormField";
import { PageHeader } from "../components/PageHeader";
import { Mark } from "../components/Row";
import { Sheet } from "../components/Sheet";
import { FilterChip, Toolbar } from "../components/Toolbar";

const plain = (v) => {
  const t = String(v ?? "").replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export default function FunnelPageContent({ initialRows }) {
  const [rows, setRows] = useState(initialRows);
  const [filter, setFilter] = useState({ stage: "all", query: "" });
  const [selectedId, setSelectedId] = useState(null);
  const [activities, setActivities] = useState([]);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState(null);
  const [pending, startTransition] = useTransition();

  const counts = useMemo(() => stageCounts(rows), [rows]);
  const visible = useMemo(() => filterProspects(rows, filter), [rows, filter]);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  function select(id) {
    setSelectedId(id);
    setMessage(null);
    setNote("");
    setActivities([]);
    startTransition(async () => setActivities(await getProspectActivities(id)));
  }

  function moveTo(stage) {
    if (!selected) return;
    const id = selected.id;
    startTransition(async () => {
      const result = await changeProspectStage(id, stage);
      if (!result.ok) {
        setMessage({ kind: "error", text: result.error });
        return;
      }
      setRows((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status: statusForStage(stage) ?? r.status } : r,
        ),
      );
      setMessage({ kind: "ok", text: `Moved to ${STAGE_LABEL[stage]}.` });
      setActivities(await getProspectActivities(id));
    });
  }

  function saveNote() {
    if (!selected) return;
    const id = selected.id;
    startTransition(async () => {
      const result = await addProspectNote(id, note);
      if (!result.ok) {
        setMessage({ kind: "error", text: result.error });
        return;
      }
      setNote("");
      setMessage({ kind: "ok", text: "Note added." });
      setActivities(await getProspectActivities(id));
    });
  }

  const actionsAllowed = selected ? canChangeStage(selected.status) : false;
  const currentStage = selected ? stageForStatus(selected.status) : null;

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="Found leads"
        subtitle="Businesses from Find leads. You contact them yourself; nothing is sent from here."
      />

      <Toolbar
        search={filter.query}
        onSearchChange={(query) => setFilter({ ...filter, query })}
      >
        {["all", ...FUNNEL_STAGES].map((stage) => (
          <FilterChip
            key={stage}
            active={filter.stage === stage}
            onClick={() => setFilter({ ...filter, stage })}
          >
            {STAGE_LABEL[stage] ?? "All"}
            <span className="text-a-text-faint">
              {stage === "all" ? rows.length : counts[stage]}
            </span>
          </FilterChip>
        ))}
      </Toolbar>

      {visible.length === 0 ? (
        <EmptyState
          title={rows.length ? "Nothing matches" : "No leads found yet"}
          hint={
            rows.length
              ? "Try another word or stage."
              : "Start a search under Find leads."
          }
        />
      ) : (
        <ul className="mt-5">
          {visible.map((row) => {
            const av = contactAvailability(row);
            const stage = stageForStatus(row.status);
            const reach = [av.phone && "phone", av.email && "email"].filter(
              Boolean,
            );
            return (
              <li
                key={row.id}
                className="border-b border-a-border last:border-0"
              >
                <button
                  type="button"
                  onClick={() => select(row.id)}
                  className="group flex min-h-[72px] w-full items-center gap-3.5 py-3 text-left"
                >
                  <Mark>{initials(row.business_name)}</Mark>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium underline-offset-4 group-hover:underline">
                      {row.business_name}
                    </span>
                    <span className="block truncate text-sm text-a-text-muted">
                      {[
                        row.city,
                        reach.length
                          ? `has ${reach.join(" and ")}`
                          : "no phone or email",
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm sm:w-[150px]">
                    {stage ? STAGE_LABEL[stage] : plain(row.status)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Sheet
        open={!!selected}
        onClose={() => setSelectedId(null)}
        title={selected?.business_name ?? ""}
      >
        {selected && (
          <div className="space-y-8 pb-4">
            <p className="text-a-text-muted">
              {[selected.city, plain(selected.status)]
                .filter(Boolean)
                .join(", ")}
            </p>

            {actionsAllowed ? (
              <>
                <div>
                  <p className="mb-2.5 text-sm text-a-text-muted">Move to</p>
                  <div className="flex flex-wrap gap-2">
                    {FUNNEL_STAGES.filter((s) => s !== currentStage).map(
                      (stage) => (
                        <Button
                          key={stage}
                          size="sm"
                          variant="secondary"
                          disabled={pending}
                          onClick={() => moveTo(stage)}
                        >
                          {STAGE_LABEL[stage]}
                        </Button>
                      ),
                    )}
                  </div>
                </div>
                <div>
                  <Labelled label="Note">
                    <textarea
                      value={note}
                      maxLength={NOTE_MAX_LENGTH}
                      onChange={(e) => setNote(e.target.value)}
                      className={`${inputClass} mt-1.5`}
                      rows={3}
                    />
                  </Labelled>
                  <div className="mt-2.5 flex items-center justify-between">
                    <Button
                      size="sm"
                      disabled={pending || !note.trim()}
                      onClick={saveNote}
                    >
                      Save note
                    </Button>
                    <span className="text-sm text-a-text-faint">
                      {note.length} of {NOTE_MAX_LENGTH}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <p className="rounded-a-md bg-a-overlay px-4 py-3 text-sm">
                This one is closed, so you can only read it.
              </p>
            )}

            <p
              role="status"
              className={`text-sm empty:hidden ${message?.kind === "ok" ? "text-a-emerald-text" : "text-a-red-text"}`}
            >
              {message?.text}
            </p>

            <section>
              <h3 className="text-xl">What happened</h3>
              <ul className="mt-2">
                {activities.map((a) => (
                  <li
                    key={a.id}
                    className="border-b border-a-border py-3 last:border-0"
                  >
                    <p>{a.note || plain(a.kind)}</p>
                    <p className="text-sm text-a-text-muted">
                      {[a.note && plain(a.kind), formatDate(a.created_at)]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </li>
                ))}
                {activities.length === 0 && (
                  <li className="text-a-text-muted">
                    {pending ? "Loading" : "Nothing yet."}
                  </li>
                )}
              </ul>
            </section>
          </div>
        )}
      </Sheet>
    </div>
  );
}
