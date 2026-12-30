import { pageMetadata } from "@/lib/seo/config";
import JsonLd from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildPersonJsonLd,
  buildFaqJsonLd,
} from "@/lib/seo/jsonLd";
import AboutPage from "@/components/pages/About";
import type { Faq } from "@/data/types";

const pageTitle = "About Prashant Khuva — Founder of Meteoric";
const pageDesc =
  "Meet Prashant Khuva, the full-stack developer behind Meteoric. Work directly with the founder who designs and builds your website, landing page, or web app.";

export const metadata = pageMetadata({
  title: pageTitle,
  description: pageDesc,
  path: "/about",
  image: undefined,
});

const crumbs = [
  { name: "Home", path: "" },
  { name: "About", path: "/about" },
];

const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);

const personJsonLd = buildPersonJsonLd();

const speakableJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: pageTitle,
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: [".sr-only", "h1"],
  },
};

const aboutFaqs: Faq[] = [
  {
    question: "Who is behind Meteoric?",
    answer:
      "Prashant Khuva, a full-stack developer based in India. Prashant founded Meteoric in 2026 and previously built FullStack Craft.",
  },
  {
    question: "Who will I talk to during the project?",
    answer:
      "Prashant, from the first call to launch. The person you talk to is the person who builds your website.",
  },
  {
    question: "Who do you work with?",
    answer:
      "Manufacturers, hotels and other growing businesses. We also work with startups on landing pages, web apps and SaaS products.",
  },
  {
    question: "What do you build with?",
    answer:
      "Mostly Next.js, React, Node.js, Tailwind CSS and Supabase. If you already use something else, we can work with it.",
  },
];

const faqSchema = buildFaqJsonLd(aboutFaqs);

export default function About() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={personJsonLd} />
      <JsonLd data={speakableJsonLd} />
      <JsonLd data={faqSchema} />
      <AboutPage crumbs={crumbs} faqs={aboutFaqs} />
    </>
  );
}
