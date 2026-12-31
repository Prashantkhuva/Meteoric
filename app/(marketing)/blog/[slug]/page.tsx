import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { SITE_URL } from "@/lib/seo/config";
import { blogPosts, getBlogPost } from "@/data/blog-posts";
import { slugToOg } from "@/data/blog-og";
import type { Article } from "@/data/types";
import ArticleContents from "@/components/blog/ArticleContents";
import PostCard, { formatDate } from "@/components/blog/PostCard";
import PostDrawing from "@/components/blog/PostDrawing";
import { postDrawing, readingTime, summarize } from "@/data/blog-summary";
import LinkList from "@/components/sections/LinkList";
import Questions from "@/components/sections/Questions";
import Split from "@/components/sections/Split";
import TopicClusterNav from "@/components/blog/TopicClusterNav";
import JsonLd from "@/components/seo/JsonLd";
import Breadcrumbs from "@/components/layout/Breadcrumbs";
import {
  buildBreadcrumbJsonLd,
  buildArticleJsonLd,
  buildFaqJsonLd,
} from "@/lib/seo/jsonLd";

export function generateStaticParams() {
  return blogPosts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) return {};
  const ogPath = slugToOg[slug];
  return {
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.description,
    alternates: { canonical: `${SITE_URL}/blog/${slug}` },
    openGraph: {
      title: post.title,
      description: post.description,
      url: `${SITE_URL}/blog/${slug}`,
      type: "article",
      publishedTime: post.published,
      modifiedTime: post.dateModified || post.published,
      authors: [post.author?.name || "Prashant Khuva"],
      tags: post.tags,
      images: [
        {
          url: `${SITE_URL}${ogPath || "/og-meteoric.jpg"}`,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@prashantkhuva_",
      creator: "@prashantkhuva_",
      title: post.title,
      description: post.description,
      images: [`${SITE_URL}${ogPath || "/og-meteoric.jpg"}`],
    },
  };
}

const postService: Record<string, { href: string; label: string }> = {
  "nextjs-seo-guide": {
    href: "/services/nextjs-development",
    label: "Next.js Development",
  },
  "no-code-vs-custom-development": {
    href: "/services/web-applications",
    label: "Web Applications",
  },
  "what-is-a-saas-development-agency": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "saas-mvp-development-cost": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "freelance-vs-agency-vs-in-house": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
  "how-much-does-it-cost-to-build-a-web-app": {
    href: "/web-app-development",
    label: "Web App Development",
  },
  "mongodb-schema-design-for-saas-billing": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "how-to-build-a-saas-mvp-step-by-step-guide": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "mongodb-vs-postgresql-for-saas": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "gsap-vs-framer-motion-production-guide": {
    href: "/startup-landing-page-design",
    label: "Startup Landing Page Design",
  },
  "supabase-vs-firebase-2026-comparison": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "nextjs-vs-remix-2026-comparison": {
    href: "/services/nextjs-development",
    label: "Next.js Development",
  },
  "what-is-a-web-development-agency": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
  "how-much-does-a-startup-website-cost": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
  "how-to-scope-a-saas-prototype-to-ship-in-weeks": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "the-meteoric-guide-to-choosing-your-tech-stack": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "how-to-choose-a-web-development-agency": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
  "react-vs-nextjs-for-startup-websites": {
    href: "/services/nextjs-development",
    label: "Next.js Development",
  },
  "how-to-implement-aeo-answer-engine-optimization-for-saas": {
    href: "/services/saas-development",
    label: "SaaS Development",
  },
  "why-visitors-leave-your-website-issues-and-solutions": {
    href: "/startup-landing-page-design",
    label: "Startup Landing Page Design",
  },
  "high-converting-landing-page-structure-for-saas": {
    href: "/startup-landing-page-design",
    label: "Startup Landing Page Design",
  },
  "long-tail-seo-strategy-for-funded-startups": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
  "ai-search-optimization-how-to-get-cited-by-chatgpt": {
    href: "/services/landing-pages",
    label: "Landing Pages",
  },
  "conversion-focused-web-design-beyond-pretty-ui": {
    href: "/startup-landing-page-design",
    label: "Startup Landing Page Design",
  },
  "startup-seo-on-a-budget-what-to-do-first": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
  "complete-website-audit-checklist-for-startups": {
    href: "/services/web-applications",
    label: "Web Applications",
  },
  "cafe-restaurant-website-design-gujarat": {
    href: "/services/landing-pages",
    label: "Landing Pages",
  },
  "restaurant-local-seo-photography-guide": {
    href: "/services/landing-pages",
    label: "Landing Pages",
  },
  "landing-page-vs-website-what-startups-need-first": {
    href: "/startup-landing-page-design",
    label: "Startup Landing Page Design",
  },
  "startup-landing-page-examples-patterns-worth-copying": {
    href: "/startup-landing-page-design",
    label: "Startup Landing Page Design",
  },
  "how-much-does-a-landing-page-cost": {
    href: "/startup-landing-page-design",
    label: "Startup Landing Page Design",
  },
  "website-redesign-or-fix-what-to-change-first": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
  "what-does-a-small-business-website-need": {
    href: "/services/startup-web-development",
    label: "Startup Web Development",
  },
};

function headingId(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function renderBold(text: string, key: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, j) => {
    const code = part.match(/^`([^`]+)`$/);
    if (code) {
      return <code key={`${key}-c${j}`}>{code[1]}</code>;
    }
    const match = part.match(/^\*\*([^*]+)\*\*$/);
    if (!match) return part;
    return <strong key={`${key}-b${j}`}>{match[1]}</strong>;
  });
}

function renderInline(text: string, key: string) {
  const parts = text.split(/(\[[^\]]+\]\([^)\s]+\))/g).filter(Boolean);
  return parts.map((part, i) => {
    const match = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (match) {
      return (
        <Link key={`${key}-a${i}`} href={match[2]}>
          {match[1]}
        </Link>
      );
    }
    return renderBold(part, `${key}-p${i}`);
  });
}

function renderBlocks(text: string, keyPrefix: string) {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, i) => {
    const key = `${keyPrefix}-${i}`;
    const lines = block.split("\n").map((l) => l.trim());

    if (lines[0].startsWith(">")) {
      const quoteLines = lines.map((l) => l.replace(/^>\s?/, ""));
      const items = quoteLines
        .slice(1)
        .filter((l) => l.startsWith("- "))
        .map((l) => l.slice(2));
      const paras = quoteLines
        .slice(1)
        .filter((l) => !l.startsWith("- ") && l.length > 0);
      return (
        <blockquote key={key}>
          <p>{renderInline(quoteLines[0], `${key}-q`)}</p>
          {items.length > 0 && (
            <ul>
              {items.map((item, j) => (
                <li key={`${key}-qi${j}`}>
                  {renderInline(item, `${key}-qi${j}`)}
                </li>
              ))}
            </ul>
          )}
          {paras.map((p, j) => (
            <p key={`${key}-qp${j}`}>{renderInline(p, `${key}-qp${j}`)}</p>
          ))}
        </blockquote>
      );
    }

    // Markdown-style table: optional caption line directly above, then header,
    // separator row (| --- |), and data rows.
    const tableStart = lines[0].startsWith("|")
      ? 0
      : lines.length > 1 && lines[1].startsWith("|")
        ? 1
        : -1;
    if (tableStart !== -1) {
      const caption = tableStart === 1 ? lines[0] : null;
      const tableLines = lines
        .slice(tableStart)
        .filter((l) => l.startsWith("|"));
      const cells = tableLines.map((l) =>
        l
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim()),
      );
      const isSeparator = (row: string[]) =>
        row.length > 0 && row.every((c) => c === "" || /^:?-{3,}:?$/.test(c));
      const header = cells[0] ?? [];
      const bodyRows = cells.slice(1).filter((r) => !isSeparator(r));
      return (
        <div key={key} className="overflow-x-auto">
          <table className="min-w-[560px]">
            {caption && (
              <caption>{renderInline(caption, `${key}-cap`)}</caption>
            )}
            <thead>
              <tr>
                {header.map((h, j) => (
                  <th key={`${key}-th${j}`} scope="col">
                    {renderInline(h, `${key}-th${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((r, ri) => (
                <tr key={`${key}-tr${ri}`}>
                  {r.map((c, ci) => (
                    <td key={`${key}-td${ri}-${ci}`}>
                      {renderInline(c, `${key}-td${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (
      lines.some((l) => l.startsWith("- ")) &&
      lines.every((l) => l.startsWith("- ") || l.length === 0)
    ) {
      return (
        <ul key={key}>
          {lines
            .filter((l) => l.startsWith("- "))
            .map((l, j) => (
              <li key={`${key}-li${j}`}>
                {renderInline(l.slice(2), `${key}-li${j}`)}
              </li>
            ))}
        </ul>
      );
    }

    if (
      lines.some((l) => /^\d+\.\s/.test(l)) &&
      lines.every((l) => /^\d+\.\s/.test(l) || l.length === 0)
    ) {
      return (
        <ol key={key}>
          {lines
            .filter((l) => /^\d+\.\s/.test(l))
            .map((l, j) => (
              <li key={`${key}-oi${j}`}>
                {renderInline(l.replace(/^\d+\.\s/, ""), `${key}-oi${j}`)}
              </li>
            ))}
        </ol>
      );
    }

    return <p key={key}>{renderInline(block, key)}</p>;
  });
}

const authorLinks = [
  { label: "X", href: "https://x.com/prashantkhuva_" },
  { label: "LinkedIn", href: "https://linkedin.com/in/prashantkhuva" },
  { label: "GitHub", href: "https://github.com/Prashantkhuva" },
  { label: "Instagram", href: "https://www.instagram.com/officialmeteoric/" },
];

export default async function BlogPost({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  const readTime = readingTime(post.sections);
  const image = slugToOg[slug] || "/og-meteoric.jpg";
  const relatedLinks = post.relatedLinks?.length
    ? post.relatedLinks
    : postService[post.slug]
      ? [postService[post.slug]]
      : [{ href: "/services", label: "Explore Services" }];

  const breadcrumbTrail = [
    { name: "Home", path: "" },
    { name: "Blog", path: "/blog" },
    { name: post.title, path: `/blog/${slug}` },
  ];

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbTrail);

  const articleJsonLd = buildArticleJsonLd({
    headline: post.title,
    description: post.description,
    image: `${SITE_URL}${image}`,
    datePublished: post.published,
    dateModified: post.dateModified || post.published,
    path: `/blog/${slug}`,
    keywords: post.tags,
  });

  const faqSchema =
    (post.faqs?.length ?? 0) > 0 ? buildFaqJsonLd(post.faqs) : null;

  const speakableJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: post.title,
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: [".sr-only", "h1"],
    },
  };

  // Page-specific suffix keeps template H2s (TL;DR, FAQ, sources, related) unique per post
  const topic = (post.seoTitle || post.title)
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();
  const relatedPosts = post.relatedBlogPosts?.length
    ? post.relatedBlogPosts
        .map((rp) => blogPosts.find((p) => p.slug === rp.slug))
        .filter((p): p is Article => p !== undefined)
        .slice(0, 3)
    : blogPosts
        .filter(
          (p) => p.slug !== slug && p.tags.some((t) => post.tags.includes(t)),
        )
        .slice(0, 3);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={articleJsonLd} />
      <JsonLd data={speakableJsonLd} />
      {faqSchema && <JsonLd data={faqSchema} />}
      <article className="article">
        <Breadcrumbs items={breadcrumbTrail} />
        <div className="wrap-page">
          <div className="article-cover">
            <header className="article-head">
              <h1 aria-label={post.title}>
                {post.title.split(" ").map((word, i) => (
                  <span key={i} aria-hidden="true">
                    <span style={{ "--k": i } as CSSProperties}>
                      {word}
                    </span>{" "}
                  </span>
                ))}
              </h1>
              <p>{post.tagline}</p>
              <p className="article-meta">
                By{" "}
                <Link href="/author/prashant-khuva" className="text-link">
                  Prashant Khuva
                </Link>
                ,{" "}
                <time dateTime={post.published}>
                  {formatDate(post.published)}
                </time>
                {post.dateModified && post.dateModified > post.published && (
                  <>
                    , updated{" "}
                    <time dateTime={post.dateModified}>
                      {formatDate(post.dateModified)}
                    </time>
                  </>
                )}
                , {readTime} min read
              </p>
            </header>
            <PostDrawing name={postDrawing(slug)} />
          </div>
        </div>
        <div className="article-sheet">
          <div className="wrap-page article-columns">
            <ArticleContents
              items={post.sections.map(({ heading }) => ({
                id: headingId(heading),
                label: heading,
              }))}
            />
            <div className="prose-text article-body">
              {post.intro && (
                <section>{renderBlocks(post.intro, "intro")}</section>
              )}
              {post.sections.map((section, i) => (
                <section
                  key={section.heading}
                  className={
                    section.heading === "TL;DR" ? "article-short" : undefined
                  }
                >
                  <h2 id={headingId(section.heading)}>
                    {section.heading === "TL;DR"
                      ? `TL;DR: ${topic}`
                      : section.heading}
                  </h2>
                  {renderBlocks(section.body, `s${i}`)}
                </section>
              ))}
              <TopicClusterNav slug={slug} />
            </div>
          </div>
        </div>
      </article>

      {post.faqs && post.faqs.length > 0 && (
        <Questions
          faqs={post.faqs}
          title={`FAQ: ${topic}`}
          id="frequently-asked-questions"
        />
      )}

      {post.furtherReading && post.furtherReading.length > 0 && (
        <Split title={`Sources: ${topic}`} id="further-reading">
          <ul className="space-y-3">
            {post.furtherReading.map((r) => (
              <li key={r.url}>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link"
                >
                  {r.title}
                </a>{" "}
                <span className="text-ink-soft">{r.source}</span>
              </li>
            ))}
          </ul>
        </Split>
      )}

      <Split title="Written by Prashant Khuva" id="author">
        <Image
          src="/prashant.png"
          alt="Prashant Khuva"
          width={96}
          height={96}
          className="article-author"
        />
        <p>
          Founder &amp; Full-Stack Developer at Meteoric. Building SaaS products
          and high-performance web applications for startups.{" "}
          <Link href="/editorial-policy" className="text-link">
            Editorial policy
          </Link>{" "}
          for this blog.
        </p>
        <p className="inline-links">
          {authorLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link"
            >
              {link.label}
            </a>
          ))}
        </p>
      </Split>

      {relatedPosts.length > 0 && (
        <section className="wrap-page page-section">
          <div className="section-head">
            <h2 id="continue-reading">Related reading: {topic}</h2>
          </div>
          <div className="post-grid is-related">
            {relatedPosts.map((related, i) => (
              <PostCard
                key={related.slug}
                post={summarize(related)}
                featured={i === 0}
                as="h3"
              />
            ))}
          </div>
        </section>
      )}

      <Split title="Have a project in mind?" id="have-a-project-in-mind">
        <p>
          From landing pages to full SaaS platforms — let&apos;s build something
          exceptional.
        </p>
        <LinkList
          items={relatedLinks.map((link) => ({
            title: link.label,
            href: link.href,
          }))}
        />
      </Split>
    </>
  );
}
