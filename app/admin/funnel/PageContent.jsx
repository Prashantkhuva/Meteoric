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
        prev.map((r) => (r.id === id ? { ...r, status: statusForStage(stage) ?? r.status } : r)),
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
    <div className="space-y-4 p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold">Lead Hunter funnel</h1>
        <p className="text-sm opacity-70">Manual outreach only. Nothing is sent from here.</p>
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilter({ ...filter, stage: "all" })}
          className={`rounded border px-3 py-1 text-sm ${filter.stage === "all" ? "font-semibold" : "opacity-70"}`}
        >
          All ({rows.length})
        </button>
        {FUNNEL_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => setFilter({ ...filter, stage })}
            className={`rounded border px-3 py-1 text-sm ${filter.stage === stage ? "font-semibold" : "opacity-70"}`}
          >
            {STAGE_LABEL[stage]} ({counts[stage]})
          </button>
        ))}
      </div>

      <input
        type="search"
        placeholder="Search name or city"
        value={filter.query}
        onChange={(e) => setFilter({ ...filter, query: e.target.value })}
        className="w-full max-w-sm rounded border px-3 py-1 text-sm"
      />

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase opacity-70">
              <tr>
                <th className="px-3 py-2">Business</th>
                <th className="px-3 py-2">City</th>
                <th className="px-3 py-2">Stage</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Phone</th>
                <th className="px-3 py-2">Email</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const av = contactAvailability(row);
                const stage = stageForStatus(row.status);
                return (
                  <tr
                    key={row.id}
                    onClick={() => select(row.id)}
                    className={`cursor-pointer border-b hover:bg-black/5 ${selectedId === row.id ? "bg-black/10" : ""}`}
                  >
                    <td className="px-3 py-2">{row.business_name}</td>
                    <td className="px-3 py-2">{row.city ?? "-"}</td>
                    <td className="px-3 py-2">{stage ? STAGE_LABEL[stage] : "-"}</td>
                    <td className="px-3 py-2 font-mono text-xs">{row.status}</td>
                    <td className="px-3 py-2">{av.phone ? "yes" : "-"}</td>
                    <td className="px-3 py-2">{av.email ? "yes" : "-"}</td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center opacity-70">
                    No prospects match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <aside className="space-y-3 rounded border p-4 text-sm">
          {!selected && <p className="opacity-70">Select a prospect to see its activity.</p>}
          {selected && (
            <>
              <div>
                <h2 className="font-semibold">{selected.business_name}</h2>
                <p className="opacity-70">
                  {selected.city ?? "-"} · status <span className="font-mono">{selected.status}</span>
                </p>
              </div>

              {!actionsAllowed && (
                <p className="rounded bg-red-500/10 px-2 py-1 text-xs">
                  Read-only ({selected.status}). Shown for reference only; no actions.
                </p>
              )}

              {actionsAllowed && (
                <div className="space-y-2">
                  <p className="text-xs uppercase opacity-70">Move to stage</p>
                  <div className="flex flex-wrap gap-2">
                    {FUNNEL_STAGES.filter((s) => s !== currentStage).map((stage) => (
                      <button
                        key={stage}
                        type="button"
                        disabled={pending}
                        onClick={() => moveTo(stage)}
                        className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                      >
                        {STAGE_LABEL[stage]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {actionsAllowed && (
                <div className="space-y-2">
                  <label className="text-xs uppercase opacity-70" htmlFor="funnel-note">
                    Add note
                  </label>
                  <textarea
                    id="funnel-note"
                    value={note}
                    maxLength={NOTE_MAX_LENGTH}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full rounded border p-2"
                    rows={3}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs opacity-70">
                      {note.length}/{NOTE_MAX_LENGTH}
                    </span>
                    <button
                      type="button"
                      disabled={pending || !note.trim()}
                      onClick={saveNote}
                      className="rounded border px-3 py-1 text-xs disabled:opacity-50"
                    >
                      Save note
                    </button>
                  </div>
                </div>
              )}

              {message && (
                <p className={message.kind === "ok" ? "text-xs text-green-700" : "text-xs text-red-700"}>
                  {message.text}
                </p>
              )}

              <div>
                <p className="mb-1 text-xs uppercase opacity-70">Activity</p>
                <ul className="space-y-2">
                  {activities.map((a) => (
                    <li key={a.id} className="border-l pl-2">
                      <span className="font-mono text-xs opacity-70">{a.kind}</span>{" "}
                      <span className="text-xs opacity-70">{new Date(a.created_at).toLocaleString()}</span>
                      {a.note && <p>{a.note}</p>}
                    </li>
                  ))}
                  {activities.length === 0 && <li className="opacity-70">No activity yet.</li>}
                </ul>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
