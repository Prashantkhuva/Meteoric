"use client";

import * as Select from "@radix-ui/react-select";
import { Search, X, ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MouseEventHandler, ReactNode, Ref } from "react";

interface ToolbarProps {
  search?: string;
  onSearchChange: (value: string) => void;
  children?: ReactNode;
  resultCount?: number;
  searchRef?: Ref<HTMLInputElement>;
}

export function Toolbar({ search, onSearchChange, children, resultCount, searchRef }: ToolbarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative flex-1 sm:max-w-xs">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-a-text-faint pointer-events-none" />
        <input
          ref={searchRef}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search..."
          className="w-full rounded-xl border border-a-border bg-a-card pl-9 pr-8 py-2 text-sm text-a-text placeholder-a-text-faint outline-none transition-all focus:border-a-accent/30 focus:bg-a-card"
          aria-label="Search"
        />
        {search && (
          <button
            onClick={() => onSearchChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-a-text-faint hover:text-a-text-muted transition-colors"
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2 overflow-x-auto flex-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-1 px-1">
        {children}
      </div>
      {resultCount !== undefined && (
        <p className="text-xs text-a-text-faint tabular-nums sm:ml-auto">{resultCount} result{resultCount !== 1 ? "s" : ""}</p>
      )}
    </div>
  );
}

export function FilterChip({ active, onClick, children }: { active?: boolean; onClick?: MouseEventHandler<HTMLButtonElement>; children?: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap select-none outline-none transition-all duration-200",
        "focus-visible:ring-1 focus-visible:ring-a-accent/30",
        active
          ? "border-a-accent/30 bg-a-accent-soft text-a-accent"
          : "border-a-border bg-a-pressed-fill text-a-text-muted hover:border-a-border hover:bg-a-pressed-fill hover:text-a-text active:scale-[0.97]"
      )}
    >
      {active && (
        <span className="h-1 w-1 shrink-0 rounded-full bg-a-accent" />
      )}
      {children}
    </button>
  );
}

interface SortDropdownProps {
  value?: string;
  onChange?: (value: string) => void;
  options: { value: string; label?: string }[];
  label?: string;
}

export function SortDropdown({ value, onChange, options, label }: SortDropdownProps) {
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger
        className={cn(
          "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap outline-none transition-all duration-200",
          "focus-visible:ring-1 focus-visible:ring-a-accent/30 active:scale-[0.97]",
          "data-[state=open]:border-a-accent/30 data-[state=open]:bg-a-accent-soft data-[state=open]:text-a-accent",
          "border-a-border bg-a-pressed-fill text-a-text-muted hover:border-a-border hover:bg-a-pressed-fill hover:text-a-text"
        )}
        aria-label={label}
      >
        <Select.Value placeholder={label} className="max-w-[220px] truncate" />
        <Select.Icon>
          <ChevronDown
            size={12}
            className="shrink-0 transition-transform duration-200 text-a-text-faint data-[state=open]:rotate-180 data-[state=open]:text-a-accent"
          />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={8}
          align="end"
          className="z-[9999] max-h-[300px] min-w-[170px] overflow-hidden rounded-xl border border-a-border bg-a-card py-1 shadow-a-float"
        >
          <Select.Viewport>
            {options.map((opt) => (
              <Select.Item
                key={opt.value}
                value={opt.value}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-xs whitespace-nowrap transition-colors outline-none",
                  "data-[state=checked]:text-a-accent data-[state=checked]:bg-a-accent/[0.06]",
                  "text-a-text-muted data-[highlighted]:bg-a-pressed-fill data-[highlighted]:text-a-text"
                )}
              >
                <Select.ItemText>{opt.label}</Select.ItemText>
                {opt.value === value && <Check size={12} className="shrink-0 text-a-accent" />}
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function ClearFiltersButton({ onClick, visible }: { onClick?: MouseEventHandler<HTMLButtonElement>; visible?: boolean }) {
  if (!visible) return null;
  return (
    <button
      onClick={onClick}
      className="h-8 shrink-0 rounded-full px-2.5 text-xs text-a-text-faint underline-offset-4 transition-colors hover:text-a-text hover:underline"
    >
      Clear filters
    </button>
  );
}
