"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import {
  CREST_BAND,
  CREST_TOP,
  LETTERS,
} from "@/components/sections/logo-paths";
import { lockScroll, unlockScroll } from "@/lib/body-scroll-lock";

/** Unlock anyway when the browser never reports the end. */
const GIVE_UP_DELAY = 4000;

/**
 * Logo opening, once per visit. A script in the page head switches it on with
 * html[data-intro]. The motion is plain CSS, so the page opens even if scripts fail.
 */
export default function Preloader() {
  const sheetRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const sheet = sheetRef.current;
    const lift = sheet?.getAnimations()[0];
    if (!lift || lift.playState === "finished") return;
    let locked = true;
    lockScroll();
    const release = () => {
      if (!locked) return;
      locked = false;
      unlockScroll();
    };
    lift.finished.then(release, release);
    const timer = window.setTimeout(release, GIVE_UP_DELAY);
    return () => {
      window.clearTimeout(timer);
      release();
    };
  }, []);

  return (
    <div className="preloader" data-preloader aria-hidden="true">
      <svg
        ref={sheetRef}
        className="preloader-sheet"
        viewBox="0 0 100 150"
        preserveAspectRatio="none"
      >
        <path d="M0 25Q50 -10 100 25V150Q50 115 0 150Z" />
      </svg>
      <svg className="preloader-logo" viewBox="0 0 1113 256">
        <clipPath id="preloader-line">
          <rect x="290" y="36" width="823" height="170" />
        </clipPath>
        <g className="preloader-crest">
          <path className="crest-top" d={CREST_TOP} />
          <path className="crest-band" d={CREST_BAND} />
        </g>
        <g clipPath="url(#preloader-line)">
          {LETTERS.map((letter, i) => (
            <path
              key={i}
              className="preloader-letter"
              style={{ "--i": i } as CSSProperties}
              d={letter}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
