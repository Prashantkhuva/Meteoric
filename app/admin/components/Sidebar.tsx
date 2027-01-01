"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Keyboard, LogOut, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Crest } from "./Crest";
import { initials } from "@/lib/client-color";
import { signOut } from "../actions";
import { ACCOUNT_PAGES, PLACES, placeOf, type NavCounts } from "./nav";

interface SidebarProps {
  userName: string;
  canManageUsers: boolean;
  counts: NavCounts | null;
  onSearch: () => void;
  onCreate: () => void;
  onShortcuts: () => void;
}

const ROW =
  "flex h-11 items-center gap-3 rounded-full text-[15px] font-medium transition-colors max-xl:w-12 max-xl:justify-center xl:px-3.5";

/** Full from 1280px, icons only from 768px. Phones use MobileBar. */
export function Sidebar({
  userName,
  canManageUsers,
  counts,
  onSearch,
  onCreate,
  onShortcuts,
}: SidebarProps) {
  const pathname = usePathname();
  const place = placeOf(pathname);
  const account = ACCOUNT_PAGES.filter((p) => !p.superadmin || canManageUsers);
  const inAccount = account.some((p) => p.href === pathname);

  const badge = (label: string, active: boolean) => {
    if (label === "Money" && counts?.late)
      return (
        <span
          className={cn(
            "ml-auto text-xs max-xl:hidden",
            !active && "text-a-red-text",
          )}
        >
          {counts.late} late
        </span>
      );
    if (label === "Clients" && counts?.move)
      return (
        <span
          className="ml-auto text-xs max-xl:hidden"
          title={`${counts.move} waiting on you`}
        >
          {counts.move}
        </span>
      );
    return null;
  };

  const pages = (items: { href: string; label: string }[], open: boolean) => (
    <div className="ad-sub max-xl:hidden" data-open={open}>
      <div>
        {items.map((page) => (
          <Link
            key={page.href}
            href={page.href}
            aria-current={pathname === page.href ? "page" : undefined}
            className="flex h-9 items-center rounded-full pl-[46px] text-sm text-a-text-faint transition-colors first:mt-1 last:mb-2 hover:text-a-text aria-[current]:font-medium aria-[current]:text-a-text"
          >
            {page.label}
          </Link>
        ))}
      </div>
    </div>
  );

  return (
    <nav
      aria-label="Main"
      className="hide-scrollbar hidden h-full w-[76px] shrink-0 flex-col overflow-y-auto px-3.5 pb-3.5 pt-6 md:flex xl:w-[236px]"
    >
      <Link
        href="/admin"
        aria-label="Meteoric, Home"
        className="mb-5 flex h-9 shrink-0 items-center gap-2.5 rounded-full text-[21px] font-medium tracking-[-0.035em] max-xl:justify-center xl:px-2.5"
      >
        <Crest className="w-[31px] shrink-0" />
        <span className="max-xl:hidden">Meteoric</span>
      </Link>

      <button
        type="button"
        onClick={onSearch}
        aria-label="Search everything"
        className={cn(
          ROW,
          "mb-4 shrink-0 bg-a-card font-normal text-a-text-muted hover:text-a-text xl:pr-2",
        )}
      >
        <Search size={18} className="shrink-0" />
        <span className="max-xl:hidden">Search</span>
        <kbd className="ml-auto rounded-full bg-[#2a2a2a] px-2.5 py-0.5 text-[13px] max-xl:hidden">
          Ctrl K
        </kbd>
      </button>

      {PLACES.map((p) => {
        const active = p === place;
        const Icon = p.icon;
        return (
          <div key={p.label} className="shrink-0">
            <Link
              href={p.pages[0].href}
              aria-label={p.label}
              aria-current={active ? "true" : undefined}
              className={cn(
                ROW,
                active
                  ? "bg-a-accent text-a-on-accent"
                  : "text-a-text-muted hover:text-a-text",
              )}
            >
              <Icon size={19} strokeWidth={1.8} className="shrink-0" />
              <span className="max-xl:hidden">{p.label}</span>
              {badge(p.label, active)}
            </Link>
            {p.pages.length > 1 && pages(p.pages, active)}
          </div>
        );
      })}

      <button
        type="button"
        onClick={onCreate}
        aria-label="Create"
        className={cn(
          ROW,
          "my-5 shrink-0 justify-center bg-a-accent text-a-on-accent hover:bg-a-navy-deep",
        )}
      >
        <Plus size={19} className="shrink-0" />
        <span className="max-xl:hidden">Create</span>
      </button>

      <div className="mt-auto shrink-0">
        {pages(account, inAccount)}
        <Link
          href="/admin/settings"
          aria-label="Settings"
          className={cn(
            "flex items-center gap-3 rounded-full py-2 transition-colors hover:bg-a-card max-xl:justify-center xl:px-2",
            inAccount && "bg-a-card",
          )}
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-a-overlay text-sm font-medium">
            {initials(userName)}
          </span>
          <span className="min-w-0 max-xl:hidden">
            <span className="block truncate text-sm font-medium">
              {userName}
            </span>
            <span className="block truncate text-xs text-a-text-muted">
              {canManageUsers ? "Settings, team" : "Settings"}
            </span>
          </span>
        </Link>
        <div className="mt-1 flex items-center gap-1 max-xl:flex-col">
          <form action={signOut} className="flex-1 max-xl:flex-none">
            <button
              type="submit"
              aria-label="Sign out"
              className="flex h-10 w-full items-center gap-3 rounded-full px-3.5 text-sm text-a-text-muted transition-colors hover:text-a-text"
            >
              <LogOut size={17} className="shrink-0" />
              <span className="max-xl:hidden">Sign out</span>
            </button>
          </form>
          <button
            type="button"
            onClick={onShortcuts}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="grid h-10 w-10 place-items-center rounded-full text-a-text-muted transition-colors hover:text-a-text"
          >
            <Keyboard size={17} />
          </button>
        </div>
      </div>
    </nav>
  );
}

/** Pages of the open place, for widths where the sidebar does not list them. */
export function SectionTabs({ canManageUsers }: { canManageUsers: boolean }) {
  const pathname = usePathname();
  const account = ACCOUNT_PAGES.filter((p) => !p.superadmin || canManageUsers);
  const pages = account.some((p) => p.href === pathname)
    ? account
    : (placeOf(pathname)?.pages ?? []);
  if (pages.length < 2) return null;
  return (
    <div className="hide-scrollbar overflow-x-auto px-4 pt-3 md:px-7 md:pt-6 xl:hidden">
      <nav
        aria-label="Pages"
        className="inline-flex rounded-full bg-a-card p-1"
      >
        {pages.map((page) => (
          <Link
            key={page.href}
            href={page.href}
            aria-current={pathname === page.href ? "page" : undefined}
            ref={(el) => {
              if (el && pathname === page.href)
                el.parentElement?.parentElement?.scrollTo({
                  left: el.offsetLeft - 40,
                });
            }}
            className="flex h-[38px] shrink-0 items-center rounded-full px-4 text-sm font-medium text-a-text-muted transition-colors aria-[current]:bg-a-accent aria-[current]:text-a-on-accent"
          >
            {page.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Phone only: search and account on top. */
export function MobileTop({
  userName,
  onSearch,
}: {
  userName: string;
  onSearch: () => void;
}) {
  return (
    <div className="flex items-center gap-2 px-4 pt-3 md:hidden">
      <Link
        href="/admin"
        aria-label="Meteoric, Home"
        className="mr-auto flex h-11 items-center"
      >
        <Crest className="w-8" />
      </Link>
      <button
        type="button"
        onClick={onSearch}
        aria-label="Search everything"
        className="grid h-11 w-11 place-items-center rounded-full bg-a-card"
      >
        <Search size={19} />
      </button>
      <Link
        href="/admin/settings"
        aria-label="Settings"
        className="grid h-11 w-11 place-items-center rounded-full bg-a-overlay text-sm font-medium"
      >
        {initials(userName)}
      </Link>
    </div>
  );
}

/** Phone only: four places and Create. Email opens from Create. */
export function MobileBar({ onCreate }: { onCreate: () => void }) {
  const place = placeOf(usePathname());
  const item = (p: (typeof PLACES)[number]) => {
    const Icon = p.icon;
    return (
      <Link
        key={p.label}
        href={p.pages[0].href}
        aria-current={p === place ? "true" : undefined}
        className="grid min-h-[50px] place-items-center content-center gap-0.5 rounded-full text-[13px] font-medium text-a-text-faint aria-[current]:text-a-text"
      >
        <Icon size={20} strokeWidth={1.8} />
        {p.label}
      </Link>
    );
  };
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[max(14px,env(safe-area-inset-bottom))] z-30 grid grid-cols-[1fr_1fr_60px_1fr_1fr] items-center rounded-full bg-[#1d1d1d] p-1.5 shadow-a-float md:hidden"
    >
      {PLACES.slice(0, 2).map(item)}
      <button
        type="button"
        onClick={onCreate}
        aria-label="Create"
        className="grid h-[50px] w-[50px] place-items-center justify-self-center rounded-full bg-a-accent text-a-on-accent"
      >
        <Plus size={22} />
      </button>
      {PLACES.slice(2, 4).map(item)}
    </nav>
  );
}
