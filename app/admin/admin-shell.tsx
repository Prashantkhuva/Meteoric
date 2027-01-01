"use client";

import { useState, useEffect, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  MobileBar,
  MobileTop,
  SectionTabs,
  Sidebar,
} from "./components/Sidebar";
import { CreateMenu } from "./components/CreateMenu";
import { HomeSkeleton, ListSkeleton } from "./components/Skeleton";
import type { NavCounts } from "./components/nav";
import { getNavCounts } from "./actions";
import { ToastProvider } from "./components/Toast";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { GlobalSearchPalette } from "./components/GlobalSearchPalette";
import { useShortcuts } from "@/hooks/useShortcuts";
import { useUserRole } from "@/lib/hooks/useUserRole";
import ErrorBoundary from "@/components/sections/ErrorBoundary";

interface AdminShellProps {
  children: React.ReactNode;
}

export function AdminShell({ children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.get("onboarding") === "1";
  const [userName, setUserName] = useState("Admin");
  const [checking, setChecking] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [counts, setCounts] = useState<NavCounts | null>(null);
  const { canManageUsers } = useUserRole();

  // Refreshed on every page change, so a paid invoice leaves the badge.
  useEffect(() => {
    if (checking) return;
    let stale = false;
    getNavCounts().then(
      (r) => {
        if (!stale && "late" in r && r.late !== undefined) setCounts(r);
      },
      () => {}, // the badges are a hint; the pages report their own errors
    );
    return () => {
      stale = true;
    };
  }, [pathname, checking]);

  useShortcuts(
    useMemo(() => {
      const go = (href: string) => {
        setShowShortcuts(false);
        router.push(href);
      };
      return {
        "?": () => setShowShortcuts((v) => !v),
        "g d": () => go("/admin"),
        "g l": () => go("/admin/leads"),
        "g c": () => go("/admin/clients"),
        "g r": () => go("/admin/reviews"),
        "g p": () => go("/admin/proposals"),
        "g i": () => go("/admin/invoices"),
        "g b": () => go("/admin/bank-accounts"),
        "g j": () => go("/admin/projects"),
        "g k": () => go("/admin/cal-bookings"),
        "g m": () => go("/admin/compose"),
        "g s": () => go("/admin/sent-emails"),
        "g u": () => go("/admin/users"),
        "g e": () => go("/admin/settings"),
      };
    }, [router]),
  );

  useEffect(() => {
    // List pages bind "/" to their own search input via useShortcuts;
    // everywhere else "/" opens the global palette.
    const listPaths = [
      "/admin/leads",
      "/admin/clients",
      "/admin/invoices",
      "/admin/proposals",
      "/admin/projects",
      "/admin/cal-bookings",
      "/admin/sent-emails",
    ];
    function onKey(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !e.altKey &&
        !e.shiftKey
      ) {
        e.preventDefault();
        setShowSearch((v) => !v);
        return;
      }
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (listPaths.includes(pathname)) return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setShowSearch(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      return;
    }
    supabase.auth
      .getUser()
      .then(({ data }) => {
        const user = data?.user;
        if (!user && !process.env.NEXT_PUBLIC_TEST_BYPASS_AUTH) {
          router.replace("/login");
          return;
        }
        const u = user!;
        setUserName(
          u.user_metadata?.full_name ||
            u.user_metadata?.name ||
            u.email?.split("@")[0] ||
            "Admin",
        );

        // Force onboarding: redirect to settings if password not yet changed
        if (
          user &&
          user.user_metadata?.onboarding_completed === false &&
          pathname !== "/admin/settings"
        ) {
          router.replace("/admin/settings?onboarding=1");
          return;
        }
      })
      .finally(() => setChecking(false));
  }, [router, pathname]);

  // Lock body scroll on admin pages; tag body so portaled modals inherit the admin tokens.
  useEffect(() => {
    document.body.style.overflow = "hidden";
    document.body.setAttribute("data-admin", "");
    return () => {
      document.body.style.overflow = "";
      document.body.removeAttribute("data-admin");
    };
  }, []);

  const frame = (content: React.ReactNode) => (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-a-background text-[15px] text-a-text">
      {!isOnboarding && (
        <Sidebar
          userName={userName}
          canManageUsers={canManageUsers}
          counts={counts}
          onSearch={() => setShowSearch(true)}
          onCreate={() => setShowCreate(true)}
          onShortcuts={() => setShowShortcuts((v) => !v)}
        />
      )}
      <main className="relative h-full min-w-0 flex-1 overflow-y-auto max-md:pb-28">
        {!isOnboarding && (
          <>
            <MobileTop
              userName={userName}
              onSearch={() => setShowSearch(true)}
            />
            <SectionTabs canManageUsers={canManageUsers} />
          </>
        )}
        {content}
      </main>
      {!isOnboarding && <MobileBar onCreate={() => setShowCreate(true)} />}
    </div>
  );

  if (checking)
    return frame(
      pathname === "/admin" ? (
        <div className="p-5 lg:px-11 lg:py-8">
          <HomeSkeleton />
        </div>
      ) : (
        <ListSkeleton />
      ),
    );

  return (
    <ToastProvider>
      {frame(
        <div key={pathname} className="ad-page">
          <ErrorBoundary>{children}</ErrorBoundary>
        </div>,
      )}
      {!isOnboarding && (
        <>
          <ShortcutsModal
            open={showShortcuts}
            onClose={() => setShowShortcuts(false)}
          />
          <CreateMenu open={showCreate} onClose={() => setShowCreate(false)} />
          {showSearch && (
            <GlobalSearchPalette onClose={() => setShowSearch(false)} />
          )}
        </>
      )}
    </ToastProvider>
  );
}
