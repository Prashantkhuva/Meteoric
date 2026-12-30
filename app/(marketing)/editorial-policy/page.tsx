import { SITE_URL, SITE_NAME, pageMetadata } from "@/lib/seo/config";
import Link from "next/link";
import JsonLd from "@/components/seo/JsonLd";
import PageHead from "@/components/sections/PageHead";
import { ORG_ID, buildBreadcrumbJsonLd } from "@/lib/seo/jsonLd";

const pageTitle = "Editorial Policy: How We Create Content";
const pageDesc =
  "How Meteoric creates, reviews, and maintains blog content. Our editorial standards ensure accuracy, expertise, and usefulness for every article.";

export const metadata = pageMetadata({
  title: pageTitle,
  description: pageDesc,
  path: "/editorial-policy",
  image: undefined,
});

export default function EditorialPolicyPage() {
  const crumbs = [
    { name: "Home", path: "" },
    { name: "Editorial Policy", path: "/editorial-policy" },
  ];

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Editorial Policy",
    description: "How Meteoric creates, reviews, and maintains blog content",
    url: `${SITE_URL}/editorial-policy`,
    publisher: {
      "@type": "Organization",
      "@id": ORG_ID,
      name: SITE_NAME,
      url: SITE_URL,
    },
  };

  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={jsonLd} />
      <PageHead
        crumbs={crumbs}
        title="How We Create Content"
        lead="Transparency about our content creation process, editorial standards, and commitment to accuracy."
      />
      <div className="wrap-page">
        <div className="prose-text">
          <h2>Who Writes Our Content</h2>
          <p>
            All blog content on withmeteoric.com is written or reviewed by{" "}
            <Link href="/author/prashant-khuva">Prashant Khuva</Link>, Founder
            &amp; Full-Stack Developer at Meteoric. Every article reflects real
            project experience — we only write about technologies and approaches
            we have shipped in production for clients. We do not publish
            AI-generated content without human review and hands-on verification.
          </p>

          <h2>Our Editorial Standards</h2>

          <h3>Accuracy First</h3>
          <p>
            Every technical claim is verified against official documentation.
            Code examples are tested. Statistics are sourced from published
            research, official benchmarks, or our own project data. When we
            reference metrics, those numbers come from real projects we have
            shipped.
          </p>

          <h3>No Speculation</h3>
          <p>
            We do not publish opinion pieces without evidence. If we recommend a
            technology, we explain why based on production experience — not
            marketing claims. If we compare tools, we disclose when we have
            direct experience versus when we are citing third-party benchmarks.
          </p>

          <h3>Regular Updates</h3>
          <p>
            Every article shows its last modified date. We review content
            quarterly for accuracy and freshness. When technology versions
            change or new data becomes available, we update the article and note
            the changes. Outdated content is either updated or archived.
          </p>

          <h2>Content Review Process</h2>
          <ol>
            {[
              "Research — gather information from official docs, benchmarks, and project experience.",
              "Draft — write with clear structure, specific examples, and actionable advice.",
              "Technical verification — test code examples, verify statistics, check links.",
              "Editorial review — check for clarity, accuracy, and completeness.",
              "Publication — publish with structured data, internal links, and citations.",
              "Monitoring — track performance and update as needed.",
            ].map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>

          <h2>Corrections</h2>
          <p>
            If you find an error in any of our articles, please contact us at{" "}
            <a href="mailto:contact@withmeteoric.com">
              contact@withmeteoric.com
            </a>
            . We will review the claim, correct the article if needed, and note
            the correction. Accuracy matters more than being right — if we made
            a mistake, we fix it.
          </p>

          <h2>Conflicts of Interest</h2>
          <p>
            Some articles reference technologies we use in client projects
            (Next.js, Supabase, Stripe, GSAP). We disclose when we have direct
            commercial experience with a tool. Our recommendations are based on
            technical merit and production experience — not affiliate
            relationships or sponsorship. We do not accept paid placements in
            editorial content.
          </p>
        </div>
      </div>
    </>
  );
}
