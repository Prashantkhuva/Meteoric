"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { gsap } from "@/lib/gsap-setup";
import { lockScroll, unlockScroll } from "@/lib/body-scroll-lock";
import { markCurtainNav } from "@/lib/curtain-nav";
import Logo from "@/components/sections/Logo";

type Phase = "open" | "covering" | "covered" | "opening";

const COVER_SECONDS = 0.32;
const OPEN_SECONDS = 0.34;
/** Show the logo only when the next page is slow. */
const LOGO_DELAY = 400;
/** Open anyway when the next page never arrives. */
const GIVE_UP_DELAY = 3000;

/** The path to animate to, or null when the browser or Next should handle the click alone. */
function curtainTarget(anchor: HTMLAnchorElement) {
  if (anchor.target === "_blank" || anchor.hasAttribute("download"))
    return null;
  if (anchor.hasAttribute("data-no-curtain")) return null;
  const href = anchor.getAttribute("href");
  if (!href || href.startsWith("#")) return null;
  const url = new URL(anchor.href);
  if (url.origin !== window.location.origin) return null;
  if (url.pathname === window.location.pathname) return null;
  return url.pathname + url.search + url.hash;
}

export default function RouteCurtain() {
  const router = useRouter();
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<SVGSVGElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const phase = useRef<Phase>("open");
  const target = useRef<string | null>(null);
  const timers = useRef<number[]>([]);
  const shownPath = useRef(pathname);

  const setPhase = useCallback((next: Phase) => {
    if (next === "open" && phase.current !== "open") unlockScroll();
    if (next !== "open" && phase.current === "open") lockScroll();
    phase.current = next;
    const root = rootRef.current;
    if (!root) return;
    root.dataset.state = next;
    root.style.visibility = next === "open" ? "hidden" : "visible";
  }, []);

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const open = useCallback(() => {
    if (phase.current === "open" || phase.current === "opening") return;
    clearTimers();
    target.current = null;
    setPhase("opening");
    logoRef.current?.style.setProperty("opacity", "0");
    gsap.killTweensOf(sheetRef.current);
    gsap.to(sheetRef.current, {
      yPercent: -100,
      duration: OPEN_SECONDS,
      ease: "power2.inOut",
      onComplete: () => setPhase("open"),
    });
  }, [clearTimers, setPhase]);

  const go = useCallback(
    (path: string) => {
      clearTimers();
      markCurtainNav();
      router.push(path, { scroll: true });
      timers.current = [
        window.setTimeout(
          () => logoRef.current?.style.setProperty("opacity", "1"),
          LOGO_DELAY,
        ),
        window.setTimeout(open, GIVE_UP_DELAY),
      ];
    },
    [clearTimers, open, router],
  );

  // The next page is on screen: uncover it.
  useEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    open();
  }, [pathname, open]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (phase.current === "opening") return;
      const anchor = (event.target as Element | null)?.closest("a");
      const path = anchor && curtainTarget(anchor);
      if (!path) return;

      event.preventDefault();
      // A second click while the sheet moves in: the latest one wins.
      target.current = path;
      if (phase.current === "covered") go(path);
      if (phase.current !== "open") return;

      setPhase("covering");
      gsap.fromTo(
        sheetRef.current,
        { yPercent: 100 },
        {
          yPercent: 0,
          duration: COVER_SECONDS,
          ease: "power2.inOut",
          onComplete: () => {
            setPhase("covered");
            if (target.current) go(target.current);
            else open();
          },
        },
      );
    };

    document.addEventListener("click", onClick, { capture: true });
    window.addEventListener("popstate", open);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("popstate", open);
    };
  }, [go, open, setPhase]);

  useEffect(() => {
    const sheet = sheetRef.current;
    return () => {
      clearTimers();
      gsap.killTweensOf(sheet);
      setPhase("open");
    };
  }, [clearTimers, setPhase]);

  return (
    <div
      ref={rootRef}
      data-curtain
      data-state="open"
      aria-hidden="true"
      className="fixed inset-0 z-[9980] overflow-hidden"
      style={{ visibility: "hidden" }}
    >
      <svg
        ref={sheetRef}
        viewBox="0 0 100 150"
        preserveAspectRatio="none"
        className="absolute -top-1/4 left-0 h-[150%] w-full fill-ink will-change-transform"
      >
        <path d="M0 25Q50 -10 100 25V150Q50 115 0 150Z" />
      </svg>
      <div
        ref={logoRef}
        className="absolute inset-0 flex items-center justify-center text-paper opacity-0 transition-opacity duration-200"
      >
        <Logo className="h-10 w-auto" />
      </div>
    </div>
  );
}
