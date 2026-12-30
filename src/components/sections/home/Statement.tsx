import type { CSSProperties } from "react";
import { homeSteps } from "@/data/home";

const WORDS =
  "You talk to the person who builds it. Meteoric is run by Prashant Khuva. No account managers in between.".split(
    " ",
  );

export default function Statement() {
  return (
    <section id="process" className="wrap-page home-section">
      <h2 className="home-statement">
        {WORDS.map((word, i) => (
          <span key={i} style={{ "--k": i } as CSSProperties}>
            {word}{" "}
          </span>
        ))}
      </h2>
      <ol className="home-steps">
        {homeSteps.map((step) => (
          <li key={step.title}>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
