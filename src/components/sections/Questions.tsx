"use client";

import type { MouseEvent } from "react";
import type { Faq } from "@/data/types";
import { ScrollTrigger } from "@/lib/gsap-setup";

export interface QuestionsProps {
  faqs: Faq[];
  title?: string;
  id?: string;
}

/** Opens and closes a question smoothly in every browser. Without JavaScript the native toggle still works. */
function toggle(event: MouseEvent<HTMLElement>) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  event.preventDefault();
  const item = event.currentTarget.parentElement as HTMLDetailsElement;
  const answer = item.querySelector<HTMLElement>(".answer")!;
  const opening = !item.open || "closing" in item.dataset;
  const from = item.open ? answer.offsetHeight : 0;

  answer.getAnimations().forEach((animation) => animation.cancel());
  item.open = true;
  item.toggleAttribute("data-closing", !opening);
  const to = opening ? answer.scrollHeight : 0;

  answer.animate(
    [
      { height: `${from}px`, opacity: opening ? 0 : 1 },
      { height: `${to}px`, opacity: opening ? 1 : 0 },
    ],
    { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  ).onfinish = () => {
    if (!opening) item.open = false;
    item.removeAttribute("data-closing");
    // The page height changed: scroll effects below need new positions.
    ScrollTrigger.refresh();
  };
}

export default function Questions({
  faqs,
  title = "Good questions",
  id = "questions",
}: QuestionsProps) {
  return (
    <section id={id} className="wrap-page page-section questions">
      <h2>{title}</h2>
      <div>
        {faqs.map((faq, i) => (
          <details key={faq.question} open={i === 0}>
            <summary onClick={toggle}>{faq.question}</summary>
            <div className="answer">
              <p>{faq.answer}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
