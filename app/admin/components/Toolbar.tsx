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

export function Toolbar({
  search,
  onSearchChange,
  children,
  resultCount,
  searchRef,
}: ToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full sm:w-[250px]">
        <Search
          size={17}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-a-text-faint pointer-events-none"
        />
        <input
          ref={searchRef}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search..."
          className="w-full h-11 rounded-full border border-transparent bg-a-card pl-11 pr-10 text-[15px] text-a-text placeholder-a-text-faint outline-none transition-colors focus:border-a-accent"
          aria-label="Search"
        />
        {search && (
          <button
            onClick={() => onSearchChange("")}
            className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-a-text-faint hover:text-a-text-muted transition-colors"
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="hide-scrollbar flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto p-0.5 sm:flex-wrap">
        {children}
      </div>
      {resultCount !== undefined && (
        <p className="text-sm text-a-text-faint sm:ml-auto">
          {resultCount} result{resultCount !== 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}

export function FilterChip({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={!!active}
      onClick={onClick}
      className={cn(
        "inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm whitespace-nowrap select-none transition-colors",
        active
          ? "border-transparent bg-a-overlay text-a-text"
          : "border-a-border text-a-text-muted hover:text-a-text",
      )}
    >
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

export function SortDropdown({
  value,
  onChange,
  options,
  label,
}: SortDropdownProps) {
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger
        className={cn(
          "inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm whitespace-nowrap transition-colors",
          "data-[state=open]:bg-a-overlay data-[state=open]:text-a-text",
          "border-a-border text-a-text-muted hover:text-a-text",
        )}
        aria-label={label}
      >
        <Select.Value placeholder={label} className="max-w-[220px] truncate" />
        <Select.Icon>
          <ChevronDown
            size={12}
            className="shrink-0 transition-transform duration-200 text-a-text-muted data-[state=open]:rotate-180 data-[state=open]:text-a-accent"
          />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={8}
          align="end"
          className="z-[9999] max-h-[300px] min-w-[170px] overflow-hidden rounded-[20px] bg-a-overlay p-1.5 shadow-a-float"
        >
          <Select.Viewport>
            {options.map((opt) => (
              <Select.Item
                key={opt.value}
                value={opt.value}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-3.5 py-2.5 text-sm whitespace-nowrap transition-colors outline-none",
                  "data-[state=checked]:text-a-accent",
                  "text-a-text-muted data-[highlighted]:bg-a-pressed-fill data-[highlighted]:text-a-text",
                )}
              >
                <Select.ItemText>{opt.label}</Select.ItemText>
                {opt.value === value && (
                  <Check size={12} className="shrink-0 text-a-accent" />
                )}
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function ClearFiltersButton({
  onClick,
  visible,
}: {
  onClick?: MouseEventHandler<HTMLButtonElement>;
  visible?: boolean;
}) {
  if (!visible) return null;
  return (
    <button
      onClick={onClick}
      className="h-[38px] shrink-0 rounded-full px-3 text-sm text-a-text-muted underline-offset-4 transition-colors hover:text-a-text hover:underline"
    >
      Clear filters
    </button>
  );
}
