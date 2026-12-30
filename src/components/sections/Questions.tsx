import type { Faq } from "@/data/types";

export interface QuestionsProps {
  faqs: Faq[];
  title?: string;
  id?: string;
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
            <summary>{faq.question}</summary>
            <p>{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
