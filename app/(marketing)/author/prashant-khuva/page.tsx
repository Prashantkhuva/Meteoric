import { blogPosts } from "@/data/blog-posts";
import type { Article } from "@/data/types";
import { SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE } from "@/lib/seo/config";
import Image from "next/image";
import LinkList from "@/components/sections/LinkList";
import PageHead from "@/components/sections/PageHead";
import Split from "@/components/sections/Split";
import JsonLd from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildPersonJsonLd,
  PERSON_ID,
} from "@/lib/seo/jsonLd";

const authorData = {
  name: "Prashant Khuva",
  title: "Founder & Full-Stack Developer",
  company: SITE_NAME,
  bio: "Full-stack developer specializing in React, Next.js, Node.js & Supabase. No account managers.",
  longBio:
    "Founder of Meteoric. Full-stack developer specializing in React, Next.js, Node.js, and Supabase. Direct founder involvement — no account managers. He writes here about the work behind those products — SaaS architecture, database design, performance, animation, and the SEO that makes them findable — based on projects actually shipped for startups, not tutorials. Every article is reviewed and verified by hand before it goes live.",
  social: {
    twitter: "https://x.com/prashantkhuva_",
    linkedin: "https://linkedin.com/in/prashantkhuva",
    github: "https://github.com/Prashantkhuva",
  },
};

const socialLinks = [
  {
    label: "X (Twitter)",
    href: authorData.social.twitter,
  },
  {
    label: "LinkedIn",
    href: authorData.social.linkedin,
  },
  {
    label: "GitHub",
    href: authorData.social.github,
  },
];

function readingTime(post: Article) {
  const words = (post.sections || []).reduce(
    (acc, s) => acc + s.body.split(/\s+/).length,
    0,
  );
  return Math.max(1, Math.ceil(words / 200));
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const AUTHOR_META_TITLE = "Prashant Khuva — Founder & Full-Stack Developer";
const AUTHOR_META_DESC =
  "Prashant Khuva — Founder & Full-Stack Developer at Meteoric. Specializes in React, Next.js, Node.js & Supabase. No account managers.";

export function generateMetadata() {
  return {
    title: AUTHOR_META_TITLE,
    description: AUTHOR_META_DESC,
    alternates: {
      canonical: `${SITE_URL}/author/prashant-khuva`,
    },
    openGraph: {
      title: AUTHOR_META_TITLE,
      description: AUTHOR_META_DESC,
      url: `${SITE_URL}/author/prashant-khuva`,
      type: "profile",
      images: [
        {
          url: `${SITE_URL}${DEFAULT_OG_IMAGE}`,
          secureUrl: `${SITE_URL}${DEFAULT_OG_IMAGE}`,
          width: 1200,
          height: 630,
          alt: `${authorData.name} — ${authorData.title}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@prashantkhuva_",
      creator: "@prashantkhuva_",
      title: AUTHOR_META_TITLE,
      description: AUTHOR_META_DESC,
      images: [`${SITE_URL}${DEFAULT_OG_IMAGE}`],
    },
  };
}

export default function AuthorPage() {
  const authorPosts = blogPosts
    .filter(
      (post) => post.author?.name === authorData.name || !post.author?.name,
    )
    .sort(
      (a, b) =>
        new Date(b.published).getTime() - new Date(a.published).getTime(),
    );

  const authorJsonLd = buildPersonJsonLd();

  const profilePageJsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    name: `${authorData.name} — ${authorData.title}`,
    description: authorData.bio,
    url: `${SITE_URL}/author/prashant-khuva`,
    mainEntity: { "@id": PERSON_ID },
  };

  const crumbs = [
    { name: "Home", path: "" },
    { name: authorData.name, path: "/author/prashant-khuva" },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(crumbs);

  return (
    <>
      <JsonLd data={authorJsonLd} />
      <JsonLd data={profilePageJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <PageHead
        crumbs={crumbs}
        title={authorData.name}
        lead={`${authorData.title} at ${authorData.company}`}
      />
      <section className="wrap-page founder">
        <Image
          src="/prashant.png"
          alt={authorData.name}
          width={400}
          height={400}
          sizes="(max-width: 860px) 100vw, 480px"
          priority
        />
        <div>
          <h2 className="sr-only">About {authorData.name}</h2>
          <p>{authorData.longBio}</p>
          <ul className="inline-links">
            {socialLinks.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <Split title="Published articles">
        <LinkList
          items={authorPosts.map((post) => ({
            title: post.title,
            href: `/blog/${post.slug}`,
            note: `${formatDate(post.published)}, ${readingTime(post)} min read`,
          }))}
        />
      </Split>
    </>
  );
}
