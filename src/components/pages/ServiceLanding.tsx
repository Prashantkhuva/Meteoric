import Link from "next/link";
import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import ContactButtons from "@/components/sections/ContactButtons";
import LinkList from "@/components/sections/LinkList";
import PageHead from "@/components/sections/PageHead";
import Questions from "@/components/sections/Questions";
import Split from "@/components/sections/Split";
import { blogPosts } from "@/data/blog-posts";
import type { Article, Service } from "@/data/types";

export interface ServiceLandingProps {
  service: Service;
  crumbs: BreadcrumbItem[];
  relatedServices?: { slug: string; name: string }[];
}

export default function ServiceLanding({
  service,
  crumbs,
  relatedServices = [],
}: ServiceLandingProps) {
  const relatedPosts = (service.relatedBlogPosts ?? [])
    .map((ref) =>
      blogPosts.find(
        (p) => p.slug === ref.slug && p.published && p.draft !== true,
      ),
    )
    .filter((p): p is Article => p !== undefined)
    .slice(0, 3);
  const location = `/services/${service.slug}`;

  return (
    <>
      <PageHead
        crumbs={crumbs}
        title={service.h1.join(" ")}
        lead={service.tagline}
      >
        <ContactButtons location={location} />
      </PageHead>

      <Split title="Quick answer">
        <p>{service.directAnswer}</p>
        {service.relatedLink && (
          <p>
            Comparing options?{" "}
            <Link href={service.relatedLink.href}>
              {service.relatedLink.text}
            </Link>
            .
          </p>
        )}
      </Split>

      {service.sections.map((section) => (
        <Split key={section.heading} title={section.heading}>
          <p>{section.body}</p>
        </Split>
      ))}

      <Questions
        faqs={service.faqs}
        title={`Questions about ${service.h1[0].toLowerCase()}?`}
      />

      {relatedPosts.length > 0 && (
        <Split title="Related articles">
          <LinkList
            items={relatedPosts.map((post) => ({
              title: post.title,
              href: `/blog/${post.slug}`,
            }))}
          />
        </Split>
      )}

      {relatedServices.length > 0 && (
        <Split title="Related services">
          <LinkList
            items={relatedServices.map((related) => ({
              title: related.name,
              href: `/services/${related.slug}`,
            }))}
          />
        </Split>
      )}
    </>
  );
}
