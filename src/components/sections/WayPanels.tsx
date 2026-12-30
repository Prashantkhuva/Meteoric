"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import { gsap } from "@/lib/gsap-setup";

const WORDS = [
  ["Responsive layout", "Works on every phone"],
  ["CMS", "You add products yourself"],
  ["SEO", "Buyers find you on Google"],
];

const PAGES = ["Home", "Products", "Contact"];
const LATER = ["New product", "New page", "New photos"];

const WAYS: { title: string; text: string; art: ReactNode }[] = [
  {
    title: "One person, start to end",
    text: "You talk to the person who designs and builds your website. No account managers in between.",
    art: (
      <div className="way-direct">
        <span className="way-you">You</span>
        <span className="way-line">
          <i />
          <b />
          <em>Account manager</em>
        </span>
        <span className="way-founder">
          <Image
            src="/prashant.png"
            alt=""
            width={400}
            height={400}
            sizes="180px"
          />
        </span>
      </div>
    ),
  },
  {
    title: "Plain words",
    text: "We explain what you get and what it costs before we start, without technical talk.",
    art: (
      <ul className="way-words">
        {WORDS.map(([hard, plain]) => (
          <li key={hard}>
            <span>{hard}</span>
            <b>{plain}</b>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "Made to last",
    text: "Clean, fast websites that you can keep using and adding to.",
    art: (
      <div className="way-site">
        {PAGES.map((page) => (
          <span key={page}>{page}</span>
        ))}
        {LATER.map((page) => (
          <span key={page} className="is-new">
            {page}
          </span>
        ))}
      </div>
    ),
  },
];

/** How we work: three panels that each show their point. Without motion they show the end picture. */
export default function WayPanels() {
  const ref = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const [direct, words, site] = gsap.utils.toArray<HTMLElement>(
        ".way-art",
        root,
      );
      const play = (trigger: HTMLElement) =>
        gsap.timeline({
          defaults: { ease: "power3.out" },
          scrollTrigger: { trigger, start: "top 90%", once: true },
        });

      const a = gsap.utils.selector(direct);
      play(direct)
        .from(a(".way-you, .way-founder"), {
          scale: 0.4,
          opacity: 0,
          duration: 0.7,
          stagger: 0.12,
          ease: "back.out(1.5)",
        })
        .from(a(".way-line i"), { scaleX: 0, duration: 0.6 }, 0.35)
        .fromTo(
          a(".way-line em"),
          { opacity: 0, scale: 0.8, y: 0, rotation: 0 },
          { opacity: 1, scale: 1, duration: 0.4 },
          0.5,
        )
        // The person in between drops out, then the line runs straight through.
        .to(
          a(".way-line em"),
          {
            y: 130,
            rotation: 14,
            opacity: 0,
            duration: 0.7,
            ease: "power2.in",
          },
          1.5,
        )
        .from(
          a(".way-line b"),
          { scaleX: 0, duration: 0.7, ease: "power2.inOut" },
          2,
        );

      gsap.utils.toArray<HTMLElement>("li", words).forEach((row, i) => {
        const at = 0.25 + i * 0.55;
        play(words)
          .from(row.firstElementChild, { opacity: 0, duration: 0.3 }, i * 0.1)
          .fromTo(
            row.firstElementChild,
            { "--strike": 0 },
            { "--strike": 1, duration: 0.4, ease: "power2.inOut" },
            at + 0.3,
          )
          .from(
            row.lastElementChild,
            { clipPath: "inset(0 100% 0 0)", x: -14, duration: 0.7 },
            at + 0.55,
          );
      });

      const c = gsap.utils.selector(site);
      play(site)
        .from(c("span:not(.is-new)"), {
          y: 24,
          opacity: 0,
          duration: 0.5,
          stagger: 0.08,
        })
        .from(
          c(".is-new"),
          {
            scale: 0.5,
            opacity: 0,
            duration: 0.55,
            stagger: 0.32,
            ease: "back.out(1.7)",
          },
          0.8,
        );
    });
    return () => mm.revert();
  }, []);

  return (
    <ul className="ways" ref={ref}>
      {WAYS.map((way, i) => (
        <li key={way.title} style={{ "--n": i } as CSSProperties}>
          <div>
            <h3>{way.title}</h3>
            <p>{way.text}</p>
          </div>
          {/* A picture of the sentence above it. */}
          <div className="way-art" aria-hidden="true">
            {way.art}
          </div>
        </li>
      ))}
    </ul>
  );
}
