"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ToastProvider } from "./components/Toast";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { GlobalSearchPalette } from "./components/GlobalSearchPalette";
import { useShortcuts } from "@/hooks/useShortcuts";
import ErrorBoundary from "@/components/sections/ErrorBoundary";

const pageTitles: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/leads": "Leads",
  "/admin/clients": "Clients",
  "/admin/cal-bookings": "Bookings",
  "/admin/proposals": "Proposals",
  "/admin/projects": "Projects",
  "/admin/invoices": "Invoices",
  "/admin/bank-accounts": "Bank Accounts",
  "/admin/follow-ups": "Follow-ups",
  "/admin/funnel": "Lead Hunter funnel",
  "/admin/search": "Run lead search",
  "/admin/decisions": "Decisions",
  "/admin/reviews": "Reviews",
  "/admin/compose": "Compose Email",
  "/admin/sent-emails": "Sent Emails",
  "/admin/users": "Users",
  "/admin/settings": "Settings",
} as const;

interface AdminShellProps {
  children: React.ReactNode;
  portalFontClass: string;
}

export function AdminShell({ children, portalFontClass }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.get("onboarding") === "1";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userName, setUserName] = useState("Admin");
  const [userEmail, setUserEmail] = useState<string | undefined | null>(null);
  const [checking, setChecking] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const title = pageTitles[pathname] || "Admin";

  const openMobile = useCallback(() => setMobileOpen(true), []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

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
        setUserEmail(u.email ?? null);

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
    document.body.classList.add(portalFontClass);
    return () => {
      document.body.style.overflow = "";
      document.body.removeAttribute("data-admin");
      document.body.classList.remove(portalFontClass);
    };
  }, [portalFontClass]);

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-a-background">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-a-accent border-t-transparent" />
          <p className="text-sm text-a-text-muted">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
      <div className="hide-scrollbar flex h-dvh min-h-0 overflow-hidden bg-a-background text-a-text">
        {!isOnboarding && (
          <Sidebar
            mobileOpen={mobileOpen}
            onMobileClose={closeMobile}
            userName={userName}
            userEmail={userEmail ?? undefined}
          />
        )}

        <div className="relative flex flex-1 flex-col min-w-0 min-h-0 h-full overflow-hidden">
          {!isOnboarding && (
            <TopBar
              title={title}
              onMenuClick={openMobile}
              onShortcuts={() => setShowShortcuts((v) => !v)}
              onSearch={() => setShowSearch(true)}
            />
          )}
          <main className="flex-1 min-h-0 overflow-auto">
            <ErrorBoundary>{children}</ErrorBoundary>
          </main>
        </div>
      </div>
      {!isOnboarding && (
        <ShortcutsModal
          open={showShortcuts}
          onClose={() => setShowShortcuts(false)}
        />
      )}
      {!isOnboarding && showSearch && (
        <GlobalSearchPalette onClose={() => setShowSearch(false)} />
      )}
    </ToastProvider>
  );
}
