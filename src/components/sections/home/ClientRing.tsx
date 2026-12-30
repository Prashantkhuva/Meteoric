"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { gsap, ScrollTrigger } from "@/lib/gsap-setup";

const SCREENS = ["max", "hotel", "shop", "zeel"];
const COUNT = 48;
const STEP = 360 / COUNT;
/** The screen that grows to full width: a hotel room reads well at any size. */
const HERO_INDEX = SCREENS.indexOf("hotel");
/** Must match the sticky rule in sections.css. */
const HOLDS =
  "(min-width: 861px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)";
/** Screens in view when the page opens: load these at once. */
const FIRST_VISIBLE = [0, 1, 2, COUNT - 2, COUNT - 1];

/** Client websites travelling along a wide curve. Decorative: the work panels name each client. */
export default function ClientRing() {
  const ringRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [scrolling, setScrolling] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry.isIntersecting),
    );
    if (ringRef.current) observer.observe(ringRef.current);
    return () => observer.disconnect();
  }, []);

  // Scrolling spins the screens past. On computers the top also holds still
  // while one screen comes to the middle and grows to the page width.
  useEffect(() => {
    const area = ringRef.current!;
    const ring = area.querySelector<HTMLElement>("[data-ring]")!;
    const turn = ring.firstElementChild!;
    const spin = turn.firstElementChild!;
    const stage = area.parentElement!;
    const copy = stage.querySelector<HTMLElement>(".home-top-copy")!;
    const button = area.querySelector("button")!;
    const mm = gsap.matchMedia();

    mm.add(HOLDS, () => {
      /** Degrees that bring the next hero screen, at least four screens away, to the middle. */
      const spinTo = () => {
        const idle = turn.getAnimations()[0];
        const turned = (Number(idle?.currentTime ?? 0) / 520000) * 360;
        const cycle = STEP * SCREENS.length;
        const first = STEP * HERO_INDEX;
        const goal =
          first + Math.ceil((turned + 4 * STEP - first) / cycle) * cycle;
        return turned - goal;
      };
      const size = { w: 1, scale: 1, y: 0 };
      const measure = () => {
        const { offsetWidth: w, offsetHeight: h } =
          spin.firstElementChild as HTMLElement;
        const side = window.innerWidth > 1360 ? 64 : 48;
        const width = Math.min(
          1360 - 64,
          window.innerWidth - side,
          (stage.offsetHeight - 48) * (w / h),
        );
        size.scale = width / w;
        size.y = (stage.offsetHeight - h * size.scale) / 2 - area.offsetTop;
      };
      const spinEase = gsap.parseEase("power1.out");
      const growEase = gsap.parseEase("power1.inOut");
      const part = (p: number, from: number, to: number) =>
        gsap.utils.clamp(0, 1, (p - from) / (to - from));

      const render = ({ progress: p }: { progress: number }) => {
        setScrolling(p > 0);
        const grow = growEase(part(p, 0.18, 0.92));
        gsap.set(spin, { rotation: spinTo() * spinEase(part(p, 0, 0.85)) });
        gsap.set(ring, {
          y: size.y * growEase(part(p, 0, 0.8)),
          scale: 1 + (size.scale - 1) * grow,
        });
        gsap.set(copy, {
          y: size.y * 0.6 * part(p, 0, 0.6),
          opacity: 1 - part(p, 0.05, 0.4),
        });
        gsap.set(button, { autoAlpha: 1 - part(p, 0, 0.1) });
      };

      measure();
      const trigger = ScrollTrigger.create({
        trigger: stage.parentElement,
        start: "top top",
        end: () =>
          `+=${stage.parentElement!.offsetHeight - stage.offsetHeight}`,
        onRefreshInit: measure,
        onRefresh: render,
        onUpdate: render,
      });
      // Keyboard users who tab back to the buttons get the buttons in view.
      const showCopy = () => {
        if (trigger.progress > 0.05) window.scrollTo({ top: 0 });
      };
      copy.addEventListener("focusin", showCopy);
      return () => {
        copy.removeEventListener("focusin", showCopy);
        gsap.set([spin, ring, copy, button], { clearProps: "all" });
        setScrolling(false);
      };
    });

    mm.add(
      "(max-width: 860px) and (prefers-reduced-motion: no-preference), (max-height: 619px) and (prefers-reduced-motion: no-preference)",
      () => {
        gsap.to(spin, {
          rotation: -4 * STEP,
          ease: "none",
          scrollTrigger: {
            trigger: stage,
            start: "top top",
            end: "bottom top",
            scrub: 0.4,
          },
        });
      },
    );
    return () => mm.revert();
  }, []);

  return (
    <div className="home-ring-area" ref={ringRef}>
      <div className="home-ring" aria-hidden="true" data-ring>
        <div
          className="home-ring-turn"
          style={{
            animationPlayState:
              paused || scrolling || !inView ? "paused" : "running",
          }}
        >
          <div className="home-ring-spin">
            {Array.from({ length: COUNT }, (_, i) => (
              <Image
                key={i}
                src={`/images/clients/${SCREENS[i % SCREENS.length]}.jpg`}
                alt=""
                width={1440}
                height={900}
                sizes={`(max-width: 860px) 82vw, ${i % SCREENS.length === HERO_INDEX ? 1360 : 720}px`}
                loading={FIRST_VISIBLE.includes(i) ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : undefined}
                style={{ transform: `rotate(${i * STEP}deg)` }}
              />
            ))}
          </div>
        </div>
      </div>
      <button
        type="button"
        className="home-ring-pause"
        aria-label={paused ? "Play moving images" : "Pause moving images"}
        onClick={() => setPaused((value) => !value)}
      >
        {paused ? (
          <Play size={18} aria-hidden="true" />
        ) : (
          <Pause size={18} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
