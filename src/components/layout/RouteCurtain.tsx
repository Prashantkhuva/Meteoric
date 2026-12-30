"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { gsap } from "@/lib/gsap-setup";
import { lockScroll, unlockScroll } from "@/lib/body-scroll-lock";
import { markCurtainNav } from "@/lib/curtain-nav";
import { CREST_BAND, CREST_TOP } from "@/components/sections/logo-paths";

type Phase = "open" | "covering" | "covered" | "opening";

const COVER_SECONDS = 0.45;
const OPEN_SECONDS = 0.55;
/** The logo starts while the sheet is still moving in. */
const LOGO_START = 0.22;
const LOGO_SECONDS = 0.5;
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
  const logoRef = useRef<SVGSVGElement>(null);
  /** The sheet stays until the logo has been seen. */
  const logoDone = useRef(0);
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
    gsap.killTweensOf([sheetRef.current, logoRef.current]);
    gsap.to(logoRef.current, {
      y: -90,
      opacity: 0,
      duration: OPEN_SECONDS * 0.6,
      ease: "power2.in",
    });
    gsap.to(sheetRef.current, {
      yPercent: -100,
      duration: OPEN_SECONDS,
      ease: "power3.inOut",
      onComplete: () => setPhase("open"),
    });
  }, [clearTimers, setPhase]);

  const go = useCallback(
    (path: string) => {
      clearTimers();
      markCurtainNav();
      // The next page starts its opening motion as the sheet lifts.
      document.documentElement.style.setProperty("--enter", "0.4s");
      router.push(path, { scroll: true });
      timers.current = [window.setTimeout(open, GIVE_UP_DELAY)];
    },
    [clearTimers, open, router],
  );

  // The next page is on screen: uncover it.
  useEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    if (phase.current !== "covered") return open();
    clearTimers();
    timers.current = [
      window.setTimeout(
        open,
        Math.max(0, logoDone.current - performance.now()),
      ),
    ];
  }, [pathname, open, clearTimers]);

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
      const logo = logoRef.current!;
      logoDone.current =
        performance.now() + (LOGO_START + LOGO_SECONDS + 0.1) * 1000;
      gsap.set(logo, { y: 0, opacity: 1 });
      gsap.fromTo(
        logo.children,
        { y: (i: number) => (i ? -60 : 110), opacity: 0 },
        {
          y: 0,
          opacity: 1,
          delay: LOGO_START,
          duration: LOGO_SECONDS,
          stagger: 0.07,
          ease: "expo.out",
          overwrite: true,
        },
      );
      gsap.fromTo(
        sheetRef.current,
        { yPercent: 100 },
        {
          yPercent: 0,
          duration: COVER_SECONDS,
          ease: "power3.inOut",
          onComplete: () => {
            setPhase("covered");
            if (target.current) go(target.current);
            else open();
          },
        },
      );
    };

    document.addEventListener("click", onClick, { capture: true });
    const onBack = () => {
      document.documentElement.style.setProperty("--enter", "0s");
      open();
    };
    window.addEventListener("popstate", onBack);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("popstate", onBack);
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
      <svg
        ref={logoRef}
        viewBox="0 0 256 256"
        className="absolute inset-0 m-auto w-[clamp(84px,9vw,128px)] overflow-visible fill-paper opacity-0"
      >
        <path d={CREST_TOP} />
        <path d={CREST_BAND} />
      </svg>
    </div>
  );
}
