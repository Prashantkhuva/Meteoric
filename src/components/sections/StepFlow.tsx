"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import LineArt from "@/components/ui/LineArt";
import { homeSteps } from "@/data/home";
import { gsap } from "@/lib/gsap-setup";

const RAYS = Array.from({ length: 48 }, (_, i) => {
  const angle = (i / 48) * Math.PI * 2;
  const far = i % 2 ? 1 : 0.86;
  const at = (x: number, y: number) =>
    `${(260 + Math.cos(angle) * x).toFixed(1)} ${(220 + Math.sin(angle) * y).toFixed(1)}`;
  return `M${at(150, 120)}L${at(258 * far, 216 * far)}`;
});

/** What each step shows beside its text, in the order of homeSteps. */
const EXTRAS: { note?: string; art: ReactNode }[] = [
  {
    note: "You get the full price in writing before we start. Extra work is priced separately.",
    art: <LineArt name="phone" />,
  },
  {
    note: "If the text is not ready, we write it for you.",
    art: <LineArt name="screen" />,
  },
  {
    art: (
      <svg className="flow-choice" viewBox="0 0 380 330">
        <path d="M190 0V72" pathLength={1} />
        <path d="M190 72L284 150L190 228L96 150Z" pathLength={1} />
        <text x="190" y="144">
          Happy
        </text>
        <text x="190" y="168">
          with it?
        </text>
        <path d="M96 150H62" pathLength={1} />
        <path d="M284 150H318" pathLength={1} />
        <g className="flow-no">
          <path d="M34 122V22M26 32L34 20L42 32" className="is-dashed" />
          <circle cx="34" cy="150" r="28" />
          <text x="34" y="157">
            No
          </text>
          <text x="4" y="216" className="is-label">
            Back
          </text>
          <text x="4" y="240" className="is-label">
            to Build
          </text>
        </g>
        <g className="flow-yes">
          <path d="M346 178V312M338 302L346 314L354 302" />
          <circle cx="346" cy="150" r="28" />
          <text x="346" y="157">
            Yes
          </text>
        </g>
      </svg>
    ),
  },
  {
    art: (
      <div className="flow-live">
        <svg viewBox="0 0 520 440">
          {RAYS.map((d) => (
            <path key={d} d={d} pathLength={1} />
          ))}
        </svg>
        <div className="flow-site">
          <p>zeelmetal.in</p>
          <Image
            src="/images/clients/zeel.jpg"
            alt=""
            width={2304}
            height={1440}
            sizes="(max-width: 860px) 70vw, 360px"
          />
        </div>
      </div>
    ),
  },
];

/** The four steps as a flow chart that draws itself with the scroll. Without motion it is complete. */
export default function StepFlow({ title }: { title: string }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const steps = gsap.utils.toArray<HTMLElement>(".flow-steps > li", root);
      steps.forEach((step) => {
        const q = gsap.utils.selector(step);
        gsap.fromTo(
          q(".flow-fill"),
          { height: 0 },
          {
            height: "100%",
            ease: "none",
            scrollTrigger: {
              trigger: step,
              start: "top 62%",
              end: "bottom 62%",
              scrub: 0.4,
            },
          },
        );

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: step,
            start: "top 72%",
            end: "top 22%",
            scrub: 0.5,
          },
        });
        tl.fromTo(
          q(".flow-node"),
          { scale: 0.4 },
          { scale: 1, duration: 0.12, ease: "back.out(3)" },
          0.14,
        )
          .fromTo(
            q(".flow-node i"),
            { scale: 0 },
            { scale: 1, duration: 0.1 },
            0.2,
          )
          .fromTo(
            q(".flow-text > *"),
            { opacity: 0, y: 34 },
            {
              opacity: 1,
              y: 0,
              duration: 0.22,
              stagger: 0.07,
              ease: "power2.out",
            },
            0.1,
          );
        const lines = q(".flow-art path[pathLength]");
        if (lines.length) {
          tl.set(lines, { strokeDasharray: 1 }, 0).fromTo(
            lines,
            { strokeDashoffset: 1 },
            {
              strokeDashoffset: 0,
              duration: 0.3,
              stagger: { amount: 0.4 },
            },
            0.15,
          );
        }
        const choice = q(".flow-choice > text");
        if (choice.length) {
          tl.fromTo(
            choice,
            { opacity: 0 },
            { opacity: 1, duration: 0.12 },
            0.5,
          ).fromTo(
            q(".flow-no, .flow-yes"),
            { opacity: 0 },
            { opacity: 1, duration: 0.14, stagger: 0.14 },
            0.68,
          );
        }
        const site = q(".flow-site");
        if (site.length) {
          tl.fromTo(
            site,
            { scale: 0.5, opacity: 0 },
            { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(1.3)" },
            0.1,
          );
        }
        tl.set({}, {}, 1);
      });
    });
    return () => mm.revert();
  }, []);

  return (
    <section className="flow" data-dark="0" ref={ref}>
      <div className="wrap-page flow-grid">
        <h2>{title}</h2>
        <ol className="flow-steps">
          {homeSteps.map((step, i) => (
            <li key={step.title}>
              <span className="flow-track" aria-hidden="true">
                <span className="flow-fill" />
              </span>
              <span className="flow-node" aria-hidden="true">
                <i />
              </span>
              <div className="flow-text">
                <h3>{step.title}</h3>
                <p>{step.text}</p>
                {EXTRAS[i].note && (
                  <p className="flow-note">{EXTRAS[i].note}</p>
                )}
              </div>
              {/* The words beside it say the same. */}
              <div className="flow-art" aria-hidden="true">
                {EXTRAS[i].art}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
