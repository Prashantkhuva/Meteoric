import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import Checkbox from "./Checkbox";
import { StatusSelect } from "./StatusSelect";

export interface ListRecord {
  id: number;
  mark: ReactNode;
  title: string;
  note: string;
  status?: string | null;
  end?: ReactNode;
}

interface RecordListProps {
  records: ListRecord[];
  /** The record shown beside the list, if there is one. */
  currentId?: number | null;
  onView: (id: number) => void;
  onStatusChange: (id: number, status: string) => void;
  editingStatus: number | null;
  statusOptions: { value: string; label: string }[];
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;
}

/** Rows with a tick box, a status that can be changed in place, and one thing to open. */
export function RecordList({
  records,
  currentId,
  onView,
  onStatusChange,
  editingStatus,
  statusOptions,
  selected,
  onToggleSelect,
  onToggleSelectAll,
}: RecordListProps) {
  return (
    <div>
      <div className="flex items-center gap-3.5 border-b border-a-border px-2 pb-3 text-sm text-a-text-faint">
        <Checkbox
          checked={records.length > 0 && selected.size === records.length}
          onChange={onToggleSelectAll}
          label="Select all"
        />
        <span aria-hidden="true">Select all</span>
      </div>
      <ul>
        {records.map((r) => (
          <li
            key={r.id}
            className={cn(
              "relative flex min-h-[68px] items-center gap-3.5 border-b border-a-border px-2 py-3 transition-colors last:border-0 hover:bg-a-card",
              r.id === currentId && "bg-a-card",
            )}
          >
            <span className="relative z-10">
              <Checkbox
                checked={selected.has(r.id)}
                onChange={() => onToggleSelect(r.id)}
                label={`Select ${r.title}`}
              />
            </span>
            {r.mark}
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onView(r.id)}
                aria-current={r.id === currentId || undefined}
                className="block max-w-full truncate text-left font-medium before:absolute before:inset-0"
              >
                {r.title}
              </button>
              <p className="truncate text-sm text-a-text-muted">{r.note}</p>
            </div>
            <div className="flex shrink-0 items-center justify-end gap-x-6 max-sm:flex-col-reverse max-sm:items-end">
              <span className="relative z-10 sm:w-[120px]">
                <StatusSelect
                  value={r.status}
                  onChange={(v) => onStatusChange(r.id, v)}
                  disabled={editingStatus === r.id}
                  options={statusOptions}
                />
              </span>
              <span className="text-right font-medium empty:max-sm:hidden sm:min-w-[96px]">
                {r.end}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
