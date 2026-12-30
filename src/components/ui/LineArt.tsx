import type { CSSProperties } from "react";
import { lineArt, type LineArtName } from "@/data/line-art";

/** A technical drawing that draws itself when the page opens. Decoration only. */
export default function LineArt({ name }: { name: LineArtName }) {
  const { viewBox, lines, thin } = lineArt[name];
  const all = lines.length + thin.length;
  return (
    <svg className="line-art" viewBox={viewBox} aria-hidden="true">
      {[...lines, ...thin].map((d, i) => (
        <path
          key={d}
          d={d}
          pathLength={1}
          className={i < lines.length ? undefined : "is-thin"}
          style={{ "--at": (i / all).toFixed(3) } as CSSProperties}
        />
      ))}
    </svg>
  );
}
