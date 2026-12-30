"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { gsap } from "@/lib/gsap-setup";
import { homeOffers } from "@/data/home";
import { lineArt } from "@/data/line-art";

/** Must match the sticky rule in sections.css. */
const HOLDS = "(min-height: 700px) and (prefers-reduced-motion: no-preference)";

/** From a point on the rack to its note, in the 2000 x 1000 stage. One per offer. */
const LINKS = [
  { x: 728, y: 200, d: "M728 200L640 142H452" },
  { x: 526, y: 498, d: "M526 498V634H452" },
  { x: 1306, y: 278, d: "M1306 278L1390 182H1556" },
  { x: 1226, y: 696, d: "M1226 696L1322 792H1556" },
];

/**
 * What a client makes: drawn line by line, then real steel, then linked to what the website does for it.
 * Without motion it shows the steel rack with all four notes.
 */
export default function ProductScene() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const stick = root.querySelector<HTMLElement>(".product-stick")!;
    const q = gsap.utils.selector(root);
    const mm = gsap.matchMedia();

    mm.add(HOLDS, () => {
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        scrollTrigger: {
          trigger: root,
          start: "top 70%",
          end: "bottom bottom",
          scrub: 0.6,
        },
      });
      const draw = { strokeDashoffset: 1 };

      tl.set(q(".product-lines path"), { strokeDasharray: 1 }, 0)
        .fromTo(
          q(".product-lines path"),
          draw,
          {
            strokeDashoffset: 0,
            duration: 0.5,
            stagger: { amount: 1 },
            ease: "power1.inOut",
          },
          0,
        )
        // Steel follows a bar of light from left to right.
        .fromTo(
          q(".product-rack img"),
          { clipPath: "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0% 0 0)", duration: 0.8, ease: "none" },
          1.6,
        )
        .fromTo(
          q(".product-lines"),
          { clipPath: "inset(-10% -10% -10% 0%)" },
          {
            clipPath: "inset(-10% -10% -10% 100%)",
            duration: 0.8,
            ease: "none",
          },
          1.6,
        );

      LINKS.forEach((_, i) => {
        const at = 2.5 + i * 0.5;
        tl.fromTo(
          q(".product-node")[i],
          { opacity: 0, scale: 0, transformOrigin: "50% 50%" },
          { opacity: 1, scale: 1, duration: 0.12, ease: "back.out(2)" },
          at,
        )
          .set(q(".product-link")[i], { strokeDasharray: 1 }, 0)
          .fromTo(
            q(".product-link")[i],
            draw,
            { strokeDashoffset: 0, duration: 0.22, ease: "none" },
            at + 0.06,
          )
          .fromTo(
            q(".product-notes li")[i],
            { opacity: 0, y: 26 },
            { opacity: 1, y: 0, duration: 0.24 },
            at + 0.2,
          );
      });
      tl.set({}, {}, 5);
    });

    return () => mm.revert();
  }, []);

  return (
    <section id="services" className="product" ref={ref}>
      <div className="product-stick wrap-page">
        <h2>What your website can do</h2>
        <div className="product-stage">
          {/* The picture sets the scene: the notes say everything. */}
          <div className="product-art" aria-hidden="true">
            <div className="product-rack">
              <Image
                src="/images/scenes/steel-rack.webp"
                alt=""
                width={1600}
                height={1000}
                sizes="(max-width: 860px) 120vw, 1100px"
              />
            </div>
            <svg className="product-wires" viewBox="0 0 2000 1000">
              <g className="product-lines">
                <g transform="translate(200)">
                  {lineArt.rack.lines.slice(0, 6).map((d) => (
                    <path key={d} d={d} pathLength={1} />
                  ))}
                  {lineArt.rack.thin.map((d) => (
                    <path key={d} d={d} pathLength={1} className="is-thin" />
                  ))}
                  {lineArt.rack.lines.slice(6).map((d) => (
                    <path key={d} d={d} pathLength={1} />
                  ))}
                </g>
              </g>
              {LINKS.map((link) => (
                <path
                  key={link.d}
                  className="product-link"
                  d={link.d}
                  pathLength={1}
                />
              ))}
              {LINKS.map((link) => (
                <g key={link.d} className="product-node">
                  <rect
                    x={link.x - 11}
                    y={link.y - 11}
                    width={22}
                    height={22}
                  />
                  <rect
                    className="product-dot"
                    x={link.x - 4}
                    y={link.y - 4}
                    width={8}
                    height={8}
                  />
                </g>
              ))}
            </svg>
          </div>
          <ul className="product-notes">
            {homeOffers.map((offer) => (
              <li key={offer.title}>
                <h3>{offer.title}</h3>
                <p>{offer.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
