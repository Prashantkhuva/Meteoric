"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

/** Shrinks each stuck panel a little while the next one slides over it. */
export default function PanelStack({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const panels = Array.from(root.children) as HTMLElement[];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const update = () => {
      frame = 0;
      panels.slice(0, -1).forEach((panel, i) => {
        const style = getComputedStyle(panel);
        if (reduced.matches || style.position !== "sticky") {
          panel.style.transform = "";
          return;
        }
        const nextTop = panels[i + 1].getBoundingClientRect().top;
        const covered =
          1 - (nextTop - parseFloat(style.top)) / panel.offsetHeight;
        const progress = Math.min(1, Math.max(0, covered));
        const depth = panels.length - 1 - i;
        panel.style.transform = progress
          ? `scale(${1 - progress * 0.05 * depth})`
          : "";
      });
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };

    // Phones: sections.css lets a panel taller than the screen scroll to its end before it sticks.
    const size = new ResizeObserver(() => {
      root.style.setProperty("--tall", `${panels[0].offsetHeight}px`);
      schedule();
    });
    if (panels[0]) size.observe(panels[0]);

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
    };
  }, []);

  return (
    <div ref={ref} className="work-panels">
      {children}
    </div>
  );
}
