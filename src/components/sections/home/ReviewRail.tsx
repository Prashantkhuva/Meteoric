"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { gsap } from "@/lib/gsap-setup";

export interface ReviewRailProps {
  title?: string;
  children: ReactNode;
}

/** A row that slides sideways: by finger, trackpad, arrow keys or the two buttons. */
export default function ReviewRail({ title, children }: ReviewRailProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  useEffect(() => {
    const rail = ref.current!;
    const measure = () => {
      const start = rail.scrollLeft < 8;
      const end = rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 8;
      setEnds((old) =>
        old.start === start && old.end === end ? old : { start, end },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    rail.addEventListener("scroll", measure, { passive: true });

    // The cards close up from the right while the row arrives. The first one
    // stays in place, because the row snaps to it.
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      if (rail.getBoundingClientRect().top < window.innerHeight) return;
      gsap.from(rail.children, {
        x: (i) => Math.min(i, 3) * 180,
        ease: "none",
        scrollTrigger: {
          trigger: rail,
          start: "top bottom",
          end: "top 35%",
          scrub: 0.4,
          onRefresh: measure,
          onLeave: measure,
        },
      });
    });
    return () => {
      observer.disconnect();
      rail.removeEventListener("scroll", measure);
      mm.revert();
    };
  }, []);

  const slide = (direction: number) => {
    const rail = ref.current!;
    const card = rail.firstElementChild as HTMLElement;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollBy({
      left: direction * (card.offsetWidth + 24),
      behavior: calm ? "auto" : "smooth",
    });
  };

  return (
    <>
      {title && (
        <div className="wrap-page section-head review-head">
          <h2>{title}</h2>
          <div className="review-arrows">
            <button
              type="button"
              aria-label="Previous review"
              disabled={ends.start}
              onClick={() => slide(-1)}
            >
              <ArrowLeft size={22} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next review"
              disabled={ends.end}
              onClick={() => slide(1)}
            >
              <ArrowRight size={22} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      <div
        ref={ref}
        className="reviews"
        tabIndex={0}
        role="region"
        aria-label="Client reviews"
        data-lenis-prevent-horizontal
      >
        {children}
      </div>
    </>
  );
}
