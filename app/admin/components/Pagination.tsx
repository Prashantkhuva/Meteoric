"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface PaginationProps {
  current: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  loading?: boolean;
}

export function Pagination({
  current,
  total,
  pageSize,
  onChange,
  loading = false,
}: PaginationProps) {
  const totalPages = Math.ceil(total / pageSize);

  const pages = useMemo(() => {
    const items: Array<number | "..."> = [];
    const delta = 1;
    for (let i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        (i >= current - delta && i <= current + delta)
      ) {
        items.push(i);
      } else if (items[items.length - 1] !== "...") {
        items.push("...");
      }
    }
    return items;
  }, [totalPages, current]);

  if (totalPages <= 1) return null;

  const start = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const end = Math.min(current * pageSize, total);

  return (
    <div className="flex items-center justify-between pt-5">
      <p className="flex items-center gap-2 text-xs text-a-text-muted tabular-nums">
        {start}&ndash;{end} of {total}
        {loading && (
          <Loader2
            size={12}
            className="animate-spin text-a-accent"
            aria-hidden="true"
          />
        )}
      </p>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onChange(current - 1)}
          disabled={current <= 1 || loading}
          className="grid h-10 w-10 place-items-center rounded-full text-a-text-muted hover:bg-a-pressed-fill hover:text-a-text disabled:opacity-20 disabled:pointer-events-none transition-colors"
          aria-label="Previous page"
        >
          <ChevronLeft size={16} />
        </button>
        {pages.map((page, i) =>
          page === "..." ? (
            <span
              key={`ellipsis-${i}`}
              className="min-w-[32px] px-2 py-1 text-xs text-a-text-muted text-center"
            >
              ...
            </span>
          ) : (
            <button
              key={page}
              onClick={() => onChange(page)}
              disabled={loading}
              aria-current={page === current ? "page" : undefined}
              aria-label={`Page ${page}`}
              className={cn(
                "grid h-10 min-w-10 place-items-center rounded-full px-2 text-sm font-medium tabular-nums transition-colors",
                page === current
                  ? "bg-a-accent text-a-on-accent"
                  : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill",
                loading && "opacity-30 pointer-events-none",
              )}
            >
              {page}
            </button>
          ),
        )}
        <button
          onClick={() => onChange(current + 1)}
          disabled={current >= totalPages || loading}
          className="grid h-10 w-10 place-items-center rounded-full text-a-text-muted hover:bg-a-pressed-fill hover:text-a-text disabled:opacity-20 disabled:pointer-events-none transition-colors"
          aria-label="Next page"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
