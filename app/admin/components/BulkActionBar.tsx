"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Trash2, X } from "lucide-react";
import { EASE } from "./motion";

interface BulkActionBarProps {
  selectedCount: number;
  onClear?: () => void;
  onDelete?: () => void;
  onStatusChange?: (status: string) => void;
  statusOptions?: { value: string; label?: string }[];
  loading?: boolean;
}

const BUTTON =
  "flex h-[38px] items-center gap-1.5 rounded-full bg-[#11111112] px-4 text-sm font-medium transition-colors hover:bg-[#11111122] disabled:pointer-events-none disabled:opacity-40";

export function BulkActionBar({
  selectedCount,
  onClear,
  onDelete,
  onStatusChange,
  statusOptions,
  loading,
}: BulkActionBarProps) {
  return (
    <AnimatePresence>
      {selectedCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="sticky bottom-6 z-30 mx-auto flex w-max max-w-full items-center gap-2 rounded-full bg-a-accent p-1.5 pl-5 text-a-on-accent shadow-a-float max-md:bottom-0"
          role="toolbar"
          aria-label="Selected rows"
        >
          <span className="text-sm font-medium whitespace-nowrap">
            {selectedCount} selected
          </span>
          {onStatusChange && statusOptions && (
            <select
              aria-label="Change status"
              value=""
              onChange={(e) => onStatusChange(e.target.value)}
              disabled={loading}
              className={`${BUTTON} min-w-0`}
              style={{ colorScheme: "light" }}
            >
              <option value="">{loading ? "Saving" : "Change status"}</option>
              {statusOptions.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
          {onDelete && (
            <button onClick={onDelete} disabled={loading} className={BUTTON}>
              <Trash2 size={15} />
              <span className="max-sm:sr-only">Delete</span>
            </button>
          )}
          <button
            onClick={onClear}
            disabled={loading}
            aria-label="Clear selection"
            className={`${BUTTON} w-[38px] justify-center px-0`}
          >
            <X size={16} className="shrink-0" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
