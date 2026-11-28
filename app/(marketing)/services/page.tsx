import { pageMetadata } from "@/lib/seo/config";
import ServicesPage from "@/components/pages/Services";
import Breadcrumbs from "@/components/layout/Breadcrumbs";
import { buildFaqJsonLd, buildBreadcrumbJsonLd } from "@/lib/seo/jsonLd";
import { serviceFaqs } from "@/data/faqs";
import JsonLd from "@/components/seo/JsonLd";

const pageTitle = "Web Design, Development & SaaS Services";
const pageDesc =
  "Websites, landing pages, web apps, and SaaS MVPs built by the founder, not an account manager. Reasonable, transparent pricing agreed after a discovery call.";

export const metadata = pageMetadata({
  title: pageTitle,
  description: pageDesc,
  path: "/services",
  image: undefined,
});

const breadcrumbTrail = [
  { name: "Home", path: "" },
  { name: "Services", path: "/services" },
];

const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbTrail);

const speakableJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Web Design & Development Agency for Startups | Meteoric",
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: [".sr-only", "h1"],
  },
};

const faqJsonLd = buildFaqJsonLd(serviceFaqs);

export default function Services() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={speakableJsonLd} />
      <JsonLd data={faqJsonLd} />
      <Breadcrumbs items={breadcrumbTrail} />
      <ServicesPage />
    </>
  );
}
