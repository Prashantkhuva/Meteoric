"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";

const SCREENS = ["max", "hotel", "shop", "zeel"];
const COUNT = 48;
/** Screens in view when the page opens: load these at once. */
const FIRST_VISIBLE = [0, 1, 2, COUNT - 2, COUNT - 1];

/** Client websites travelling along a wide curve. Decorative: the work panels name each client. */
export default function ClientRing() {
  const ringRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry.isIntersecting),
    );
    if (ringRef.current) observer.observe(ringRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="home-ring-area" ref={ringRef}>
      <div className="home-ring" aria-hidden="true" data-ring>
        <div
          className="home-ring-turn"
          style={{
            animationPlayState: paused || !inView ? "paused" : "running",
          }}
        >
          {Array.from({ length: COUNT }, (_, i) => (
            <Image
              key={i}
              src={`/images/clients/${SCREENS[i % SCREENS.length]}.jpg`}
              alt=""
              width={1440}
              height={900}
              sizes="(max-width: 860px) 82vw, 720px"
              loading={FIRST_VISIBLE.includes(i) ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : undefined}
              style={{ transform: `rotate(${(i * 360) / COUNT}deg)` }}
            />
          ))}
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
