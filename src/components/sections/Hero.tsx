"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  Suspense,
  lazy,
} from "react";
import { useGSAP } from "@gsap/react";
import { gsap, ScrollTrigger, SplitText } from "@/lib/gsap-setup";
import Link from "next/link";
import GridLines from "@/components/ui/GridLines";
import { trackEvent } from "@/lib/analytics/gtag";
import { openCalModal } from "@/components/ui/cal-modal-store";
import StatsBar from "@/components/sections/StatsBar";

const HeroScene = lazy(() => import("./HeroScene"));

function HeroFallback() {
  return (
    <div
      className="absolute inset-0"
      style={{
        background:
          "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(40,60,120,0.12) 0%, var(--hero-void) 70%)",
      }}
    />
  );
}

function Hero() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mainTextRef = useRef<HTMLSpanElement>(null);
  const mutedTextRef = useRef<HTMLSpanElement>(null);
  const subtextRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const [sceneReady, setSceneReady] = useState(false);

  // 3D scene is decorative (aria-hidden) — load it only after the full page
  // load event + an idle slot, so three.js (~1MB, 3s eval) never contends
  // with hydration, hero text, or LCP work.
  useEffect(() => {
    let idle: number | ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      idle =
        typeof requestIdleCallback !== "undefined"
          ? requestIdleCallback(() => setSceneReady(true), { timeout: 5000 })
          : setTimeout(() => setSceneReady(true), 3000);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (typeof cancelIdleCallback !== "undefined")
        cancelIdleCallback(idle as number);
      else clearTimeout(idle);
    };
  }, []);

  const openCal = useCallback(() => openCalModal(), []);

  useGSAP(
    () => {
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        document.querySelectorAll<HTMLElement>(".split-line").forEach((el) => {
          el.style.transform = "none";
        });
        return;
      }

      const run = () => {
        const mainSplit = new SplitText(mainTextRef.current, {
          type: "lines",
          linesClass: "split-line",
          aria: "manual" as "auto",
        });
        const mutedSplit = new SplitText(mutedTextRef.current, {
          type: "lines",
          linesClass: "split-line",
          aria: "manual" as "auto",
        });
        const allLines = [...mainSplit.lines, ...mutedSplit.lines];

        gsap.set(allLines, { opacity: 1 });

        const tl = gsap.timeline({
          defaults: { ease: "power3.out", duration: 0.55 },
        });
        tl.fromTo(allLines, { y: 60 }, { y: 0, stagger: 0.1 })
          .from(subtextRef.current, { y: 30 }, "-=0.25")
          .from(ctaRef.current, { y: 30 }, "-=0.15");

        ScrollTrigger.create({
          trigger: containerRef.current!.parentElement!,
          start: "top top",
          end: "bottom top",
          scrub: 0.5,
          onUpdate: (self) => {
            if (vignetteRef.current) {
              vignetteRef.current.style.opacity = String(
                0.6 + self.progress * 0.4,
              );
            }
          },
        });

        gsap.to(containerRef.current, {
          y: 100,
          opacity: 0,
          ease: "none",
          scrollTrigger: {
            trigger: containerRef.current!.parentElement!,
            start: "top top",
            end: "60% top",
            scrub: 0.5,
          },
        });
      };

      run();
    },
    { scope: containerRef },
  );

  return (
    <section
      id="home"
      className="relative min-h-screen w-full overflow-hidden flex items-center"
      style={{ background: "var(--hero-void)" }}
    >
      {/* 3D scene canvas */}
      <div className="absolute inset-0" aria-hidden="true">
        <Suspense fallback={<HeroFallback />}>
          {sceneReady ? <HeroScene /> : <HeroFallback />}
        </Suspense>
      </div>

      {/* Center glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 40% 35% at 50% 50%, rgba(60,90,180,0.08) 0%, transparent 70%)",
        }}
      />

      {/* Vignette */}
      <div
        ref={vignetteRef}
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 50%, transparent 0%, var(--hero-void) 100%)",
          opacity: 0.6,
        }}
      />

      {/* Top/bottom fade */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(to bottom, var(--hero-void) 0%, transparent 6%, transparent 94%, var(--hero-void) 100%)",
        }}
      />

      <GridLines />

      <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-6 md:px-12 flex flex-col justify-start min-h-screen pt-32 pb-16 md:justify-center md:py-20">
        <div
          ref={containerRef}
          className="grid grid-cols-1 md:grid-cols-[1fr_0.55fr] gap-x-8 gap-y-2 md:gap-x-12 md:gap-y-0 items-start"
        >
          {/* Headline */}
          <div className="max-w-md">
            <h1
              className="font-medium uppercase tracking-[0.16em] mb-3"
              style={{
                color: "var(--hero-fg)",
                fontSize: "clamp(0.75rem, 1vw, 0.8125rem)",
                lineHeight: 1.4,
                textShadow: "0 1px 2px rgba(1,4,5,0.85)",
              }}
            >
              Web Design & Development for Startups & Small Businesses
            </h1>
            <p
              className="font-semibold leading-[1.1] tracking-[-0.02em] mb-2"
              style={{
                color: "var(--hero-fg)",
                fontSize: "clamp(2.25rem, 6vw, 2.5rem)",
              }}
            >
              <span ref={mainTextRef} className="block">
                Ship Fast.{" "}
              </span>
              <span
                ref={mutedTextRef}
                className="block"
                style={{ color: "var(--hero-fg)" }}
              >
                Ship Right.{" "}
              </span>
              <span className="block" style={{ color: "var(--hero-fg)" }}>
                Ship Meteoric.
              </span>
            </p>
          </div>

          {/* Description — mobile: under headline; desktop: right column */}
          <div ref={subtextRef} className="max-w-[260px] md:pt-2 md:ml-20">
            <p
              className="leading-relaxed"
              style={{
                color: "var(--hero-fg)",
                fontSize: "clamp(0.875rem, 1.2vw, 1rem)",
              }}
            >
              Websites, landing pages, and web apps — designed, built, and
              launched.
            </p>
          </div>

          {/* CTAs */}
          <div
            ref={ctaRef}
            className="max-w-md flex flex-row items-center gap-3 mt-4 md:mt-0"
          >
            <button
              type="button"
              onClick={() => {
                trackEvent("booking_click", { button_location: "/hero" });
                openCal();
              }}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full transition-all outline-none cursor-pointer h-8 gap-2 border-0 px-3.5 text-[13px] font-medium shadow-none group hover:opacity-85"
              style={{
                background: "var(--hero-fg)",
                color: "var(--hero-void)",
              }}
            >
              Book a call
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 12 12"
                className="size-2 -rotate-90 transition-transform duration-150 group-hover:translate-x-px"
              >
                <path
                  fill="currentColor"
                  d="M.996 4.248a.75.75 0 0 1 1.281-.53l3.72 3.72 3.72-3.72a.75.75 0 0 1 1.061 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L.996 4.779a.75.75 0 0 1 0-5.331Z"
                />
              </svg>
            </button>

            <Link
              href="/#process"
              className="inline-flex items-center gap-2 rounded-full px-4 py-3 text-[13px] font-semibold transition-all duration-300 hover:opacity-70"
              style={{
                color: "var(--hero-fg)",
              }}
            >
              See How We Build
            </Link>
          </div>
        </div>
      </div>

      {/* Stats strip — mobile only, inside hero (atomik-style bottom strip) */}
      <div className="md:hidden absolute inset-x-0 bottom-0 z-10">
        <StatsBar strip />
      </div>
    </section>
  );
}

export default Hero;
