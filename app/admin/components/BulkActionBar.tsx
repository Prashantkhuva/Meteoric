"use client";

import { useState } from "react";
import { X, Trash2 } from "lucide-react";

interface BulkActionBarProps {
  selectedCount: number;
  onClear?: () => void;
  onDelete?: () => void;
  onStatusChange?: (status: string) => void;
  statusOptions?: { value: string; label?: string }[];
  loading?: boolean;
}

export function BulkActionBar({ selectedCount, onClear, onDelete, onStatusChange, statusOptions, loading }: BulkActionBarProps) {
  const [status, setStatus] = useState("");

  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-a-border bg-a-card px-4 py-3 md:px-6 flex items-center justify-between shadow-a-float">
      <span className="text-sm text-a-text-muted">
        {selectedCount} selected
      </span>
      <div className="flex items-center gap-2">
        <button
          onClick={onClear}
          disabled={loading}
          className="rounded-lg border border-a-border px-3 py-1.5 text-xs text-a-text-faint hover:text-a-text-muted transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          <X size={12} className="inline mr-1" />
          Clear
        </button>
        {onDelete && (
          <button
            onClick={onDelete}
            disabled={loading}
            className="rounded-lg bg-a-error-tint border border-a-red/30 px-3 py-1.5 text-xs text-a-red-text hover:bg-a-error-tint transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <Trash2 size={12} className="inline mr-1" />
            Delete
          </button>
        )}
        {onStatusChange && statusOptions && (
          <select
            value={status}
            onChange={(e) => { onStatusChange(e.target.value); setStatus(""); }}
            disabled={loading}
            className="rounded-lg border border-a-border bg-a-input-fill px-3 py-1.5 text-xs text-a-text-muted outline-none disabled:opacity-40 disabled:pointer-events-none"
            style={{ colorScheme: "dark" }}
          >
            <option value="">Change status...</option>
            {statusOptions.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
