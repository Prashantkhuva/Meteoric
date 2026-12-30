import { homeFaqs } from "@/data/faqs";

export default function Questions() {
  return (
    <section id="questions" className="wrap-page home-section home-questions">
      <h2>Good questions</h2>
      <div>
        {homeFaqs.map((faq, i) => (
          <details key={faq.question} open={i === 0}>
            <summary>{faq.question}</summary>
            <p>{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
