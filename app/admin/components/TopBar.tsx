"use client";

import { Menu, LogOut, Keyboard, Search } from "lucide-react";
import { signOut } from "../actions";

interface TopBarProps {
  title: string;
  onMenuClick: () => void;
  onShortcuts: () => void;
  onSearch: () => void;
}

export function TopBar({ title, onMenuClick, onShortcuts, onSearch }: TopBarProps) {
  return (
    <header className="flex items-center justify-between h-14 shrink-0 px-4 lg:px-6 border-b border-a-border bg-a-card/90 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="rounded-a-sm p-1.5 text-a-text-muted hover:bg-a-pressed-fill hover:text-a-text transition-colors lg:hidden"
          aria-label="Open menu"
        >
          <Menu size={18} />
        </button>
        <span className="font-a-display text-base font-semibold text-a-text">
          {title}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={onSearch}
          className="flex items-center gap-1.5 rounded-full border border-a-border bg-a-card px-3 py-1 text-[11px] font-medium text-a-text-muted transition-colors hover:text-a-text"
          aria-label="Global search"
          title="Global search (Ctrl / ⌘ + K)"
        >
          <Search size={13} />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden rounded border border-a-border bg-a-overlay px-1 text-[9px] font-medium text-a-text-muted sm:inline">
            ⌘K
          </kbd>
        </button>
        <button
          onClick={onShortcuts}
          className="flex items-center gap-1.5 rounded-full border border-a-border bg-a-card px-3 py-1 text-[11px] font-medium text-a-text-muted transition-colors hover:text-a-text"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <Keyboard size={13} />
          <span className="hidden sm:inline">?</span>
        </button>
        <form action={signOut} className="lg:hidden">
          <button
            type="submit"
            className="rounded-a-sm p-1.5 text-a-text-muted hover:bg-a-pressed-fill hover:text-a-text transition-colors"
            aria-label="Sign out"
          >
            <LogOut size={18} />
          </button>
        </form>
        <div className="flex items-center gap-2 rounded-full border border-a-border px-3 py-1 bg-a-success-tint">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-a-emerald opacity-75 animate-ping" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-a-emerald" />
          </span>
          <span className="text-[10px] font-semibold text-a-emerald-text tracking-wider uppercase">Live</span>
        </div>
      </div>
    </header>
  );
}
