"use client";

import { Check, FileText, Pause, Pencil, Play, Trash2, X } from "lucide-react";
import { formatShort } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/utils";
import { Button } from "../components/Button";
import { ClientMark } from "../components/Row";
import { StatusBadge } from "../components/StatusBadge";
import { ContractPanel } from "./ContractPanel";
import { displayServices, type ProjectRow } from "./types";

const NEXT: Record<string, [status: string, label: string, icon: typeof Play]> =
  {
    planning: ["in_progress", "Start project", Play],
    in_progress: ["review", "Ready for review", Check],
    review: ["completed", "Complete", Check],
    on_hold: ["in_progress", "Resume", Play],
  };

const DOCUMENTS = [
  ["welcome", "Welcome"],
  ["agreement", "Agreement"],
  ["acceptance", "Thank you / NOC"],
] as const;

export function ProjectDetail({
  project: p,
  onEdit,
  onDelete,
  onStatusChange,
  busy,
}: {
  project: ProjectRow;
  onEdit: (p: ProjectRow) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, status: string) => void;
  busy: boolean;
}) {
  const next = NEXT[p.status];
  const client = p.client?.company || p.client?.name;
  const facts = [
    ["Budget", Number(p.budget) && formatMoney(Number(p.budget), p.currency)],
    ["Started", p.start_date && formatShort(p.start_date)],
    ["Deadline", p.deadline && formatShort(p.deadline)],
    ["Services", displayServices(p.services)],
    ["Created", formatShort(p.created_at)],
  ].filter(([, value]) => value);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3.5">
        <ClientMark id={p.client_id} name={client || p.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{client || "No client"}</p>
          {p.client?.company && (
            <p className="truncate text-sm text-a-text-muted">
              {p.client.name}
            </p>
          )}
        </div>
        <StatusBadge status={p.status} />
      </div>

      <div className="flex flex-wrap gap-2.5">
        {next && (
          <Button
            icon={next[2]}
            loading={busy}
            onClick={() => onStatusChange(p.id, next[0])}
          >
            {next[1]}
          </Button>
        )}
        <Button variant="secondary" icon={Pencil} onClick={() => onEdit(p)}>
          Edit
        </Button>
        {["planning", "in_progress", "review"].includes(p.status) && (
          <Button
            variant="secondary"
            icon={Pause}
            disabled={busy}
            onClick={() => onStatusChange(p.id, "on_hold")}
          >
            Put on hold
          </Button>
        )}
      </div>

      {p.description && <p className="whitespace-pre-wrap">{p.description}</p>}

      <dl className="grid grid-cols-[110px_1fr] gap-y-2.5">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-a-text-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {p.notes && (
        <section>
          <h3 className="font-medium">Notes</h3>
          <p className="mt-1 whitespace-pre-wrap text-a-text-muted">
            {p.notes}
          </p>
        </section>
      )}

      <section className="border-t border-a-border pt-5">
        <h3 className="font-medium">Documents</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {DOCUMENTS.map(([type, label]) => (
            <Button
              key={type}
              size="sm"
              variant="secondary"
              icon={FileText}
              onClick={() =>
                window.open(`/api/documents/${type}/${p.id}`, "_blank")
              }
            >
              {label}
            </Button>
          ))}
        </div>
      </section>

      <ContractPanel projectId={p.id} />

      <div className="flex flex-wrap justify-between gap-2 border-t border-a-border pt-4">
        {!["completed", "cancelled"].includes(p.status) && (
          <Button
            size="sm"
            variant="ghost"
            icon={X}
            disabled={busy}
            onClick={() => onStatusChange(p.id, "cancelled")}
          >
            Cancel project
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          onClick={() => onDelete(p.id)}
          className="text-a-red-text"
        >
          Delete
        </Button>
      </div>
    </div>
  );
}
