"use client";

import { useEffect, useRef } from "react";
import type { Drawing } from "@/data/blog-summary";

/** The article's subject as a line drawing. It draws itself on arrival and again on hover. */
export default function PostDrawing({ name }: { name: Drawing }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = ref.current!;
    const card = box.closest(".post-card, .article-cover") ?? box;
    const draw = () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const svg = box.firstElementChild!;
      if (svg.getAnimations().length) return;
      // The paths live in another file and take this value from here.
      svg.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: 1500,
        easing: "cubic-bezier(0.5, 0, 0.2, 1)",
      });
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) draw();
    });
    observer.observe(box);
    card.addEventListener("mouseenter", draw);
    return () => {
      observer.disconnect();
      card.removeEventListener("mouseenter", draw);
    };
  }, []);

  return (
    <span className="post-drawing" ref={ref} aria-hidden="true">
      <svg viewBox="0 0 1000 1000">
        <use href={`/images/blog/drawings-1.svg#${name}`} />
      </svg>
    </span>
  );
}
