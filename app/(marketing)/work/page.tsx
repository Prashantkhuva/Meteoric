import { SITE_URL, SITE_NAME, pageMetadata } from "@/lib/seo/config";
import WorkPage from "@/components/pages/Work";
import Breadcrumbs from "@/components/layout/Breadcrumbs";
import { projects } from "@/data/projects";
import { workFaqs } from "@/data/faqs";
import JsonLd from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  ORG_ID,
} from "@/lib/seo/jsonLd";

const pageTitle = "Web Design & Development Projects — Live Examples";
const pageDesc =
  "Browse websites, landing pages, and web apps built by Meteoric, with live links, stack details, and the build story behind each project.";

export const metadata = pageMetadata({
  title: pageTitle,
  description: pageDesc,
  path: "/work",
  image: undefined,
});

const breadcrumbTrail = [
  { name: "Home", path: "" },
  { name: "Work", path: "/work" },
];

const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbTrail);

const faqJsonLd = buildFaqJsonLd(workFaqs);

const speakableJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: pageTitle,
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: [".sr-only", "h1"],
  },
};

const creativeWorkSchema = {
  "@context": "https://schema.org",
  "@graph": projects
    .filter((p) => p.slug && p.draft !== true)
    .map((p) => ({
      "@type": "CreativeWork",
      name: p.name,
      description: p.description,
      url: `${SITE_URL}/work/${p.slug}`,
      image: `${SITE_URL}${p.image}`,
      keywords: p.technology.join(", "),
      author: {
        "@type": "Organization",
        "@id": ORG_ID,
        name: SITE_NAME,
        url: SITE_URL,
      },
      inLanguage: "en-US",
    })),
};

export default function Work() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={speakableJsonLd} />
      <JsonLd data={creativeWorkSchema} />
      <JsonLd data={faqJsonLd} />
      <Breadcrumbs
        items={breadcrumbTrail}
        containerClassName="max-w-7xl mx-auto px-6 md:px-12"
      />
      <WorkPage />
    </>
  );
}
