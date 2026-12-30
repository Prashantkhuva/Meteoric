import HomePage from "@/components/pages/Home";
import HomeHashScroll from "./HomeHashScroll";
import {
  DEFAULT_DESCRIPTION,
  SITE_TITLE,
  SITE_URL,
  pageMetadata,
} from "@/lib/seo/config";
import JsonLd from "@/components/seo/JsonLd";
import { buildFaqJsonLd, buildBreadcrumbJsonLd } from "@/lib/seo/jsonLd";
import { homeFaqs } from "@/data/faqs";

/** Approved reviews refresh every five minutes. */
export const revalidate = 300;

// No `title` here — inherits the site default (SITE_TITLE) from the root layout.
export const metadata = pageMetadata({
  title: undefined,
  description: DEFAULT_DESCRIPTION,
  path: "/",
  image: undefined,
});

const breadcrumbJsonLd = buildBreadcrumbJsonLd([{ name: "Home", path: "" }]);

const speakableJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: SITE_TITLE,
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: ["h1", ".home-top p"],
  },
};

const faqSchema = buildFaqJsonLd(homeFaqs);

const navigationSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SiteNavigationElement",
      name: "Main Navigation",
      description: "Primary site navigation links",
      url: SITE_URL,
      hasPart: [
        {
          "@type": "SiteNavigationElement",
          name: "Work",
          url: `${SITE_URL}/work`,
        },
        {
          "@type": "SiteNavigationElement",
          name: "Services",
          url: `${SITE_URL}/services`,
        },
        {
          "@type": "SiteNavigationElement",
          name: "About",
          url: `${SITE_URL}/about`,
        },
        {
          "@type": "SiteNavigationElement",
          name: "Blog",
          url: `${SITE_URL}/blog`,
        },
        {
          "@type": "SiteNavigationElement",
          name: "Contact",
          url: `${SITE_URL}/contact`,
        },
      ],
    },
  ],
};

export default async function Home() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={navigationSchema} />
      <JsonLd data={speakableJsonLd} />
      <JsonLd data={faqSchema} />
      <HomePage />
      <HomeHashScroll />
    </>
  );
}
