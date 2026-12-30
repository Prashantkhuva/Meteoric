import type { CSSProperties } from "react";
import BuildScene from "./BuildScene";

const WORDS =
  "You talk to the person who builds it. Meteoric is run by Prashant Khuva. No account managers in between.".split(
    " ",
  );

export default function Statement() {
  return (
    <section id="process" className="wrap-page page-section">
      <h2 className="lit-statement">
        {WORDS.map((word, i) => (
          <span key={i} style={{ "--k": i } as CSSProperties}>
            {word}{" "}
          </span>
        ))}
      </h2>
      <BuildScene />
    </section>
  );
}
