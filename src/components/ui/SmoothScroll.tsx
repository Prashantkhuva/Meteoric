import { useEffect, useRef } from "react";
import Lenis from "lenis";
import { usePathname } from "next/navigation";

const isPageLocked = () => document.body.style.overflow === "hidden";

export default function SmoothScroll() {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) return;

    // ponytail: dynamic import avoids SSR crash — gsap + ScrollTrigger only exist in browser
    let cleanupScrollTrigger = () => {};
    let pinObserver: MutationObserver | null = null;
    let styleObserver: MutationObserver | null = null;
    let tickerFn: ((time: number) => void) | null = null;

    const init = () => {
      Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
        ([{ default: gsap }, { ScrollTrigger }]) => {
          gsap.registerPlugin(ScrollTrigger);

          const lenis = new Lenis({
            duration: 0.8,
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            smoothWheel: true,
            wheelMultiplier: 1.0,
            touchMultiplier: 1.5,
            infinite: false,
            // While a pop-up locks the page, the browser scrolls inside the pop-up.
            prevent: isPageLocked,
          });
          lenisRef.current = lenis;

          // Wire Lenis ↔ ScrollTrigger so pin/scrub work with smooth scroll
          lenis.on("scroll", ScrollTrigger.update);
          // ponytail: pin-spacer changes scrollHeight but Lenis's ResizeObserver has 250ms debounce,
          // so Lenis caches a stale limit near the bottom. Fix: force resize when pin-spacer appears.
          pinObserver = new MutationObserver(() => lenis.resize());
          pinObserver.observe(document.body, { childList: true });
          // lockScroll sets body overflow:hidden, which collapses documentElement.scrollHeight
          // to the viewport. A resize during the lock caches limit:0 and wheel scroll dies
          // (target clamps to 0). The unlock clears the body style attribute — not a childList
          // mutation — so re-measure on every body style change (lock and unlock).
          styleObserver = new MutationObserver(() => {
            lenis.resize();
            if (isPageLocked()) {
              // End a scroll that is still gliding; staying stopped would also block the pop-up.
              lenis.stop();
              lenis.start();
            }
          });
          styleObserver.observe(document.body, {
            attributes: true,
            attributeFilter: ["style"],
          });
          tickerFn = (time) => {
            lenis.raf(time * 1000);
          };
          gsap.ticker.add(tickerFn);
          gsap.ticker.lagSmoothing(0);

          function handleAnchorClick(event: MouseEvent) {
            const link = (event.target as Element).closest('a[href*="#"]');
            if (!link) return;
            const raw = link.getAttribute("href")!;
            const hashIndex = raw.indexOf("#");
            const hash = raw.slice(hashIndex);
            const linkPath = raw.slice(0, hashIndex) || "/";
            if (linkPath !== window.location.pathname) return;
            const target =
              hash === "#"
                ? document.body
                : document.querySelector<HTMLElement>(hash);
            if (!target) return;
            event.preventDefault();
            lenis.scrollTo(target);
            window.history.replaceState(null, "", raw);
          }

          document.addEventListener("click", handleAnchorClick);

          cleanupScrollTrigger = () => {
            document.removeEventListener("click", handleAnchorClick);
            pinObserver?.disconnect();
            styleObserver?.disconnect();
            if (tickerFn) gsap.ticker.remove(tickerFn);
            lenis.destroy();
            lenisRef.current = null;
          };
        },
      );
    };

    // Defer smooth-scroll setup so it doesn't compete with first render.
    if (typeof requestIdleCallback !== "undefined") {
      requestIdleCallback(init, { timeout: 1500 });
    } else {
      setTimeout(init, 200);
    }

    return () => {
      cleanupScrollTrigger();
    };
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    const scrollTarget = hash ? document.querySelector<HTMLElement>(hash) : 0;

    const attempt = () => {
      if (lenisRef.current) {
        // Re-measure: a lock/unlock during the transition can leave limit:0 cached.
        lenisRef.current.resize();
        lenisRef.current.scrollTo(scrollTarget || 0, {
          immediate: !hash,
        });
      }
    };
    attempt();
    // Lenis init is deferred to idle — retry once it's available. Without a hash there is
    // nothing to retry, and scrolling to 0 would throw back a visitor who already scrolled.
    const timeoutId = hash ? window.setTimeout(attempt, 1500) : undefined;

    return () => window.clearTimeout(timeoutId);
  }, [pathname]);

  return null;
}
