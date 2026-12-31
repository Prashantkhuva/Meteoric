"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { SplitText } from "gsap/SplitText";
import { gsap, ScrollTrigger } from "@/lib/gsap-setup";

gsap.registerPlugin(SplitText);

/** Headings rise line by line. The big statement has its own effect. */
const HEADINGS =
  "main .page-section h2:not(.lit-statement, .sr-only), .article-body section h2, .site-footer h2";
/** Rows and cards rise one after another. */
const ITEMS = [
  ".section-head p",
  ".split > div > p",
  ".big-rows li",
  ".check-list li",
  ".facts > div",
  ".link-list li",
  ".step-list li",
  ".questions details",
  ".fit-panels > div",
  ".founder img",
  ".screens img",
  ".next-project",
  ".article-body section:not(.article-short) > :not(h2)",
  ".article-body .series",
  ".is-related .post-card",
  ".article-author",
]
  .map((selector) => `main ${selector}`)
  .join();

/** The one reveal style of the public pages. Hides only what is still below the screen. */
export default function ScrollMotion() {
  const pathname = usePathname();

  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const below = (selector: string) =>
        gsap.utils
          .toArray<HTMLElement>(selector)
          .filter((el) => el.getBoundingClientRect().top > window.innerHeight);

      below(HEADINGS).forEach((heading) => {
        SplitText.create(heading, {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit: (split) =>
            gsap.from(split.lines, {
              yPercent: 110,
              duration: 1.1,
              ease: "expo.out",
              stagger: 0.09,
              // Back to plain text, so later changes and resizes are safe.
              onComplete: () => split.revert(),
              scrollTrigger: { trigger: heading, start: "top 88%", once: true },
            }),
        });
      });

      const items = below(ITEMS);
      // Opacity only: hidden visibility would take links out of the Tab order.
      gsap.set(items, { y: 56, opacity: 0 });
      ScrollTrigger.batch(items, {
        start: "top 92%",
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, {
            y: 0,
            opacity: 1,
            duration: 1,
            ease: "expo.out",
            stagger: 0.08,
            clearProps: "transform,opacity",
          }),
      });

      // The short answer lights up word by word while you read it.
      below(".article-short > :not(h2)").forEach((text) => {
        SplitText.create(text, {
          type: "words",
          aria: "none",
          autoSplit: true,
          onSplit: (split) =>
            gsap.from(split.words, {
              opacity: 0.2,
              ease: "none",
              stagger: 0.1,
              scrollTrigger: {
                trigger: text,
                start: "top 85%",
                end: "bottom 55%",
                scrub: true,
              },
            }),
        });
      });

      // Client screens grow into place while their panel arrives.
      below("main .work-panel").forEach((panel) => {
        gsap.from(panel.querySelector("img"), {
          scale: 0.78,
          ease: "none",
          scrollTrigger: {
            trigger: panel,
            start: "top bottom",
            end: "top 25%",
            scrub: true,
          },
        });
      });

      // The phone travels faster than the website behind it.
      gsap.utils
        .toArray<HTMLElement>("main .project-cover-phone")
        .forEach((phone) => {
          gsap.fromTo(
            phone,
            { yPercent: 32 },
            {
              yPercent: 0,
              ease: "none",
              scrollTrigger: {
                trigger: phone.parentElement,
                start: "top 60%",
                end: "bottom bottom",
                scrub: true,
              },
            },
          );
        });

      // The footer curve flattens as the footer fills the screen.
      gsap.to(".site-footer", {
        borderTopLeftRadius: "50% 0px",
        borderTopRightRadius: "50% 0px",
        ease: "none",
        scrollTrigger: {
          trigger: ".site-footer",
          start: "top 85%",
          end: "top 15%",
          scrub: true,
        },
      });
    });
    return () => mm.revert();
  }, [pathname]);

  return null;
}
