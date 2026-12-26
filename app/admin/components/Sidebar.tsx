"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Calendar,
  Landmark,
  FileText,
  FolderKanban,
  Receipt,
  PenSquare,
  Mail,
  Settings,
  LogOut,
  X,
  ChevronRight,
  Star,
  Brain,
  CalendarClock,
  Filter,
  Search,
} from "lucide-react";
import { useEffect, useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { signOut } from "../actions";
import Logo from "@/components/sections/Logo";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useUserRole } from "@/lib/hooks/useUserRole";

// v2: sections were regrouped, so old collapsed-index state would hide the wrong groups.
const SECTIONS_KEY = "meteo_sections_v2";

const sections = [
  {
    label: null,
    items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Pipeline",
    items: [
      { href: "/admin/leads", label: "Leads", icon: Users },
      { href: "/admin/follow-ups", label: "Follow-ups", icon: CalendarClock },
      { href: "/admin/funnel", label: "Lead Hunter funnel", icon: Filter },
      { href: "/admin/search", label: "Run lead search", icon: Search },
      { href: "/admin/decisions", label: "Decisions", icon: Brain },
      { href: "/admin/cal-bookings", label: "Bookings", icon: Calendar },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/proposals", label: "Proposals", icon: FileText },
      { href: "/admin/invoices", label: "Invoices", icon: Receipt },
      { href: "/admin/bank-accounts", label: "Bank Accounts", icon: Landmark },
    ],
  },
  {
    label: "Delivery",
    items: [
      { href: "/admin/projects", label: "Projects", icon: FolderKanban },
      { href: "/admin/clients", label: "Clients", icon: Briefcase },
      { href: "/admin/reviews", label: "Reviews", icon: Star },
    ],
  },
  {
    label: "Comms",
    items: [
      { href: "/admin/compose", label: "Compose", icon: PenSquare },
      { href: "/admin/sent-emails", label: "Sent Emails", icon: Mail },
    ],
  },
];

const bottomLinks = [
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function loadPref(key: string, fallback: number[] | null): number[] | null {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw);
  } catch { /* ignore */ }
  return fallback;
}

function savePref(key: string, val: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch { /* ignore */ }
}

type NavSection = (typeof sections)[number];

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose: () => void;
  userName?: string;
  userEmail?: string;
}

export function Sidebar({ mobileOpen, onMobileClose, userName, userEmail }: SidebarProps) {
  const pathname = usePathname();
  const mobileTrapRef = useFocusTrap(mobileOpen);
  const { canManageUsers } = useUserRole();

  const [closedSections, setClosedSections] = useState(() => {
    const saved = loadPref(SECTIONS_KEY, null);
    if (saved !== null) return new Set(saved);
    const s = new Set<number>();
    sections.forEach((section, i) => {
      if (section.label && !section.items.some((item) => pathname === item.href)) {
        s.add(i);
      }
    });
    return s;
  });

  const isSectionActive = useCallback(
    (section: NavSection) => section.items.some((item) => pathname === item.href),
    [pathname]
  );

  // Opening a page always reveals its own group so the active link is never hidden.
  useEffect(() => {
    const idx = sections.findIndex((sec) => sec.label && sec.items.some((item) => pathname === item.href));
    if (idx === -1) return;
    setClosedSections((prev) => {
      if (!prev.has(idx)) return prev;
      const next = new Set(prev);
      next.delete(idx);
      return next;
    });
  }, [pathname]);

  useEffect(() => { savePref(SECTIONS_KEY, [...closedSections]); }, [closedSections]);

  function toggleSection(index: number) {
    setClosedSections((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });
  }

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && mobileOpen) onMobileClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mobileOpen, onMobileClose]);

  const nav = (
    <nav className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center h-14 px-5 border-b border-a-border shrink-0">
        <Link href="/admin" className="flex items-center" aria-label="Meteoric Admin">
          <Logo light className="!block w-[100px]" />
        </Link>
      </div>

      {/* Nav items */}
      <div className="flex-1 min-h-0 py-3 px-2.5 overflow-y-auto overflow-x-hidden">
        {sections.map((section, si) => {
          const isClosed = closedSections.has(si);
          const active = isSectionActive(section);
          const isSingle = !section.label;

          if (isSingle) {
            return (
              <div key={si} className="mb-2">
                {section.items.map((link) => {
                  const linkActive = pathname === link.href;
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={onMobileClose}
                      className={cn(
                        "group flex items-center gap-2.5 rounded-lg px-3 py-[7px] text-[13px] font-medium transition-all duration-150 relative",
                        linkActive
                          ? "bg-a-accent/[0.07] text-a-accent"
                          : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill"
                      )}
                    >
                      {linkActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-a-accent" />
                      )}
                      <Icon size={15} strokeWidth={linkActive ? 2 : 1.5} className="shrink-0" />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          }

          return (
            <div key={si} className={si > 0 ? "mt-1" : ""}>
              <button
                onClick={() => toggleSection(si)}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-[5px] text-[10px] font-semibold uppercase tracking-[0.12em] rounded-md transition-colors",
                  active ? "text-a-accent hover:text-a-accent" : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill"
                )}
              >
                <span>{section.label}</span>
                <motion.span
                  animate={{ rotate: isClosed ? 0 : 90 }}
                  transition={{ duration: 0.15 }}
                  className="opacity-40"
                >
                  <ChevronRight size={10} />
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {!isClosed && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-0.5 pb-1">
                      {section.items.map((link) => {
                        const linkActive = pathname === link.href;
                        const Icon = link.icon;
                        return (
                          <Link
                            key={link.href}
                            href={link.href}
                            onClick={onMobileClose}
                            className={cn(
                              "group flex items-center gap-2.5 rounded-lg px-3 py-[7px] text-[13px] font-medium transition-all duration-150 relative",
                              linkActive
                                ? "bg-a-accent/[0.07] text-a-accent"
                                : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill"
                            )}
                          >
                            {linkActive && (
                              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-a-accent" />
                            )}
                            <Icon size={15} strokeWidth={linkActive ? 2 : 1.5} className="shrink-0" />
                            <span className="truncate">{link.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}

        {canManageUsers && (
          <div className="mt-1">
            <button
              onClick={() => toggleSection(sections.length)}
              className={cn(
                "w-full flex items-center justify-between px-3 py-[5px] text-[10px] font-semibold uppercase tracking-[0.12em] rounded-md transition-colors",
                pathname === "/admin/users"
                  ? "text-a-accent hover:text-a-accent"
                  : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill"
              )}
            >
              <span>Team</span>
              <motion.span
                animate={{ rotate: closedSections.has(sections.length) ? 0 : 90 }}
                transition={{ duration: 0.15 }}
                className="opacity-40"
              >
                <ChevronRight size={10} />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {!closedSections.has(sections.length) && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeInOut" }}
                  className="overflow-hidden"
                >
                  <div className="space-y-0.5 pb-1">
                    {(() => {
                      const linkActive = pathname === "/admin/users";
                      const Icon = Users;
                      return (
                        <Link
                          href="/admin/users"
                          onClick={onMobileClose}
                          className={cn(
                            "group flex items-center gap-2.5 rounded-lg px-3 py-[7px] text-[13px] font-medium transition-all duration-150 relative",
                            linkActive
                              ? "bg-a-accent/[0.07] text-a-accent"
                              : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill"
                          )}
                        >
                          {linkActive && (
                            <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-a-accent" />
                          )}
                          <Icon size={15} strokeWidth={linkActive ? 2 : 1.5} className="shrink-0" />
                          <span className="truncate">Users</span>
                        </Link>
                      );
                    })()}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Bottom */}
      <div className="border-t border-a-border shrink-0">
        <div className="p-2.5 space-y-0.5">
          {bottomLinks.map((link) => {
            const active = pathname === link.href;
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={onMobileClose}
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg px-3 py-[7px] text-[13px] font-medium transition-all duration-150 relative",
                  active
                    ? "bg-a-accent/[0.07] text-a-accent"
                    : "text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill"
                )}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-a-accent" />
                )}
                <Icon size={15} strokeWidth={active ? 2 : 1.5} className="shrink-0" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>

        {/* User info */}
        <div className="px-2.5 pb-3">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-a-pressed-fill border border-a-border">
            <div className="h-7 w-7 rounded-full bg-a-accent flex items-center justify-center text-[10px] font-bold text-a-on-accent shrink-0">
              {(userName || "A").charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-a-text-muted truncate leading-tight">{userName || "Admin"}</p>
              <p className="text-[10px] text-a-text-faint truncate leading-tight mt-0.5">{userEmail || ""}</p>
            </div>
          </div>
          <form action={signOut} className="mt-1">
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-[7px] text-[12px] text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill transition-all"
            >
              <LogOut size={14} />
              Sign out
            </button>
          </form>
        </div>
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-56 xl:w-60 h-full min-h-0 overflow-hidden border-r border-a-border bg-a-card shrink-0">
        {nav}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-a-overlay-scrim backdrop-blur-sm lg:hidden"
              onClick={onMobileClose}
            />
            <motion.aside
              ref={mobileTrapRef}
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="fixed left-0 top-0 z-50 h-full w-72 border-r border-a-border bg-a-card lg:hidden"
            >
              <div className="flex items-center justify-end h-14 px-4 border-b border-a-border">
                <button
                  onClick={onMobileClose}
                  className="rounded-lg p-1.5 text-a-text-faint hover:bg-a-pressed-fill hover:text-a-text-muted transition-colors"
                  aria-label="Close menu"
                >
                  <X size={18} />
                </button>
              </div>
              {nav}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
