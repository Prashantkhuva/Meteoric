import { pageMetadata } from "@/lib/seo/config";
import ServicesPage from "@/components/pages/Services";
import { buildFaqJsonLd, buildBreadcrumbJsonLd } from "@/lib/seo/jsonLd";
import { serviceFaqs } from "@/data/faqs";
import JsonLd from "@/components/seo/JsonLd";

const pageTitle = "Website Design and Development Services";
const pageDesc =
  "Websites, product catalogues, landing pages and web apps for small businesses and manufacturers. Full price in writing before we start.";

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
  name: pageTitle,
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
      <ServicesPage crumbs={breadcrumbTrail} />
    </>
  );
}
