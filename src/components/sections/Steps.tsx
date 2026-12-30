import type { HomeCard } from "@/data/types";

export default function Steps({ steps }: { steps: HomeCard[] }) {
  return (
    <ol className="step-list">
      {steps.map((step) => (
        <li key={step.title}>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
        </li>
      ))}
    </ol>
  );
}
