import { memo } from "react";
import { CREST_BAND, CREST_TOP, LETTERS } from "./logo-paths";

export interface LogoProps {
  className?: string;
  /** Black logo for a light background. Without it the logo is white. */
  light?: boolean;
  /** Adds the `crest-intro` class, which the entry motion hooks onto. */
  intro?: boolean;
}

const Logo = memo(function Logo({
  className = "",
  light = false,
  intro = false,
}: LogoProps) {
  return (
    <svg
      viewBox="0 0 1113 256"
      width={90}
      fill="currentColor"
      role="img"
      aria-label="Meteoric"
      className={`shrink-0 ${light ? "text-ink" : "text-paper"} ${intro ? "crest-intro" : ""} ${className}`}
    >
      <path className="crest-top" d={CREST_TOP} />
      <path className="crest-band" d={CREST_BAND} />
      <path className="crest-word" d={LETTERS.join("")} />
    </svg>
  );
});

export default Logo;
