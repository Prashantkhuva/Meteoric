"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import Image from "next/image";
import { Check } from "lucide-react";
import { gsap } from "@/lib/gsap-setup";
import { homeSteps } from "@/data/home";

/** Must match the sticky rule in sections.css. */
const HOLDS = "(min-height: 560px) and (prefers-reduced-motion: no-preference)";

/**
 * The four steps next to one client website that gets built while you scroll.
 * Without motion it shows the finished website and all four steps.
 */
export default function BuildScene() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const steps = gsap.utils.toArray<HTMLElement>(".build-steps li", root);
    const stick = root.querySelector<HTMLElement>(".build-stick")!;
    const q = gsap.utils.selector(root);
    const mm = gsap.matchMedia();

    mm.add(HOLDS, () => {
      const show = (time: number) => {
        const active = Math.min(steps.length - 1, Math.floor(time));
        steps.forEach((step, i) => {
          step.toggleAttribute("data-active", i === active);
          step.style.setProperty(
            "--p",
            String(gsap.utils.clamp(0, 1, time - i)),
          );
        });
      };

      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onUpdate: () => show(tl.time()),
        scrollTrigger: {
          trigger: root,
          start: () => `top ${parseFloat(getComputedStyle(stick).top)}px`,
          end: "bottom bottom",
          scrub: 0.5,
        },
      });

      // Talk: the brief gets filled in.
      tl.set(q(".build-talk"), { opacity: 1 }, 0)
        .fromTo(
          q(".build-talk dd"),
          { clipPath: "inset(0 100% 0 0)" },
          {
            clipPath: "inset(0 0% 0 0)",
            duration: 0.34,
            stagger: 0.38,
            ease: "none",
          },
          0.08,
        )
        .to(q(".build-talk"), { yPercent: -30, opacity: 0, duration: 0.2 }, 0.9)
        // Build: an empty page, its blocks, then the finished design.
        .fromTo(
          q(".build-site"),
          { yPercent: 240 },
          { yPercent: 0, duration: 0.32 },
          0.92,
        )
        .fromTo(
          q(".build-wire > i"),
          { opacity: 0, scale: 0.86 },
          { opacity: 1, scale: 1, duration: 0.12, stagger: 0.035 },
          1.14,
        )
        .fromTo(
          q(".build-shot"),
          { clipPath: "inset(0 0 100% 0)" },
          { clipPath: "inset(0 0 0% 0)", duration: 0.34, ease: "none" },
          1.46,
        )
        .fromTo(
          q(".build-phone"),
          { yPercent: 130 },
          { yPercent: 0, duration: 0.3 },
          1.66,
        )
        // Review: a change is asked for, then made.
        .fromTo(
          q(".build-ask"),
          { opacity: 0, scale: 0.7 },
          { opacity: 1, scale: 1, duration: 0.14, ease: "back.out(1.6)" },
          2.1,
        )
        .fromTo(
          q(".build-missing"),
          { opacity: 1 },
          { opacity: 0, duration: 0.1 },
          2.48,
        )
        .fromTo(
          q(".build-done"),
          { opacity: 0, scale: 0.7 },
          { opacity: 1, scale: 1, duration: 0.14, ease: "back.out(1.6)" },
          2.54,
        )
        .to(
          q(".build-ask, .build-done"),
          { opacity: 0, y: -12, duration: 0.12 },
          2.92,
        )
        // Launch: the client's colour fills the scene and the address appears.
        .fromTo(
          q(".build-flood"),
          { clipPath: "circle(0% at 50% 100%)" },
          {
            clipPath: "circle(150% at 50% 100%)",
            duration: 0.42,
            ease: "power1.inOut",
          },
          3,
        )
        .fromTo(
          q(".build-address span"),
          { clipPath: "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0% 0 0)", duration: 0.24, ease: "none" },
          3.12,
        )
        .fromTo(
          q(".build-scale"),
          { scale: 0.92 },
          { scale: 1, duration: 0.4, ease: "power1.inOut" },
          3.05,
        )
        .set({}, {}, 4);
      show(0);

      return () =>
        steps.forEach((step) => {
          step.removeAttribute("data-active");
          step.style.removeProperty("--p");
        });
    });

    return () => mm.revert();
  }, []);

  return (
    <div className="build" ref={ref}>
      <div className="build-stick">
        <ol className="build-steps">
          {homeSteps.map((step, i) => (
            <li key={step.title} style={{ "--i": i } as CSSProperties}>
              <div>
                <h3>{step.title}</h3>
                <div className="build-text">
                  <p>{step.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>

        {/* A picture of the steps: the words beside it say the same. */}
        <div className="build-stage" aria-hidden="true">
          <div className="build-flood" />
          <dl className="build-talk">
            <dt>What do you make?</dt>
            <dd>Stainless steel racks, stands and trolleys.</dd>
            <dt>What do your buyers need?</dt>
            <dd>To see the full range and ask for a price quickly.</dd>
          </dl>
          <div className="build-scale">
            <div className="build-site">
              <div className="build-bar">
                <b />
                <b />
                <b />
                <div className="build-address">
                  <span>zeelmetal.in</span>
                </div>
              </div>
              <div className="build-page">
                {/* Blocks sit exactly where the finished page has them. */}
                <div className="build-wire">
                  <i style={{ inset: "2.4% 85.6% 93.6% 3.3%" }} />
                  <i style={{ inset: "3% 33% 94% 56.5%" }} />
                  <i style={{ inset: "2.2% 13.2% 93.8% 75.1%" }} />
                  <i style={{ inset: "2% 3.3% 93.6% 89%" }} />
                  <i style={{ inset: "10% 1.1% 0 1.1%" }} />
                  <i style={{ inset: "42.2% 28.8% 46.2% 28.9%" }} />
                  <i style={{ inset: "59.5% 33.4% 34.4% 33.4%" }} />
                  <i style={{ inset: "70.1% 47.5% 23.7% 34.7%" }} />
                  <i style={{ inset: "70.1% 34.7% 23.7% 53.3%" }} />
                </div>
                <div className="build-shot">
                  <Image
                    src="/images/clients/zeel.jpg"
                    alt=""
                    width={2304}
                    height={1440}
                    sizes="(max-width: 860px) 92vw, 760px"
                  />
                  <div className="build-missing" />
                </div>
              </div>
              <p className="build-ask">Add a WhatsApp button</p>
              <p className="build-done">
                <Check size={18} />
                Done
              </p>
            </div>
            <Image
              className="build-phone"
              src="/images/clients/zeel-phone.jpg"
              alt=""
              width={780}
              height={1688}
              sizes="200px"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
