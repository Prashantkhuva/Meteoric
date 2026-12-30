import { pageMetadata, absoluteUrl } from "@/lib/seo/config";
import JsonLd from "@/components/seo/JsonLd";
import { buildBreadcrumbJsonLd, buildFaqJsonLd } from "@/lib/seo/jsonLd";
import Contact from "@/components/pages/Contact";
import type { Faq } from "@/data/types";

const pageTitle = "Contact — Email or Book a Free Call";
const pageDesc =
  "Reach Meteoric by email or book a call. What happens after you get in touch, the project types we take on, and answers to common questions.";

export const metadata = pageMetadata({
  title: pageTitle,
  description: pageDesc,
  path: "/contact",
  image: undefined,
});

const crumbs = [
  { name: "Home", path: "" },
  { name: "Contact", path: "/contact" },
];

const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);

const webPageJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: pageTitle,
  url: absoluteUrl("/contact"),
  description: pageDesc,
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: ["h1"],
  },
};

const contactFaqs: Faq[] = [
  {
    question: "Is the call free?",
    answer:
      "Yes. It is a short video call and you do not have to decide anything on it.",
  },
  {
    question: "What should I tell you?",
    answer:
      "What your business does, who your buyers are and what the website should do for you. If you have an old website or a catalogue, send that too.",
  },
  {
    question: "Who will I speak with?",
    answer: "Prashant Khuva, who runs Meteoric and builds the websites.",
  },
  {
    question: "Can I email instead of booking?",
    answer: "Yes. Write to contact@withmeteoric.com.",
  },
];

const faqJsonLd = buildFaqJsonLd(contactFaqs);

export default function ContactPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={webPageJsonLd} />
      <JsonLd data={faqJsonLd} />
      <Contact crumbs={crumbs} faqs={contactFaqs} />
    </>
  );
}
