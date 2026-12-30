"use client";

import { useRef, useState } from "react";
import PostCard from "@/components/blog/PostCard";
import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import PageHead from "@/components/sections/PageHead";
import type { PostSummary } from "@/data/blog-summary";

const categories = ["All", "SaaS", "Web Dev", "SEO", "Design", "Startup"];

const categoryMap: Record<string, (p: PostSummary) => boolean> = {
  All: () => true,
  SaaS: (p) =>
    p.tags.some((t) =>
      [
        "SaaS",
        "MongoDB",
        "PostgreSQL",
        "Database Design",
        "Billing",
        "MVP",
        "Backend",
        "Database",
      ].includes(t),
    ),
  "Web Dev": (p) =>
    p.tags.some((t) =>
      [
        "React",
        "Next.js",
        "GSAP",
        "Framer Motion",
        "Animation",
        "Frameworks",
        "Performance",
      ].includes(t),
    ),
  SEO: (p) =>
    p.tags.some((t) =>
      [
        "SEO",
        "AEO",
        "AI Search",
        "GEO",
        "Technical SEO",
        "Keywords",
        "Content Strategy",
      ].includes(t),
    ),
  Design: (p) =>
    p.tags.some((t) =>
      ["Landing Pages", "CRO", "Conversion", "UI/UX", "Web Design"].includes(t),
    ),
  Startup: (p) =>
    p.tags.some((t) =>
      ["Startup", "Agency", "Startups", "Website Audit"].includes(t),
    ),
};

/** Opens the list: the question most small businesses ask first. */
const FIRST = "what-does-a-small-business-website-need";

export default function BlogContent({
  crumbs,
  posts: all,
}: {
  crumbs: BreadcrumbItem[];
  posts: PostSummary[];
}) {
  const [active, setActive] = useState("All");
  const section = useRef<HTMLElement>(null);
  const posts = all
    .filter(categoryMap[active])
    .sort(
      (a, b) =>
        Number(b.slug === FIRST) - Number(a.slug === FIRST) ||
        b.published.localeCompare(a.published),
    );

  return (
    <>
      <PageHead
        crumbs={crumbs}
        title="Know this before you build a website"
        lead="What it costs, what you need and how buyers find you. Written by the founder, from real projects."
      />
      <section className="wrap-page post-list" ref={section}>
        <div className="post-filter" role="group" aria-label="Topics">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={active === category}
              onClick={() => {
                setActive(category);
                // Further down the page, a new topic starts at its first article.
                if (section.current!.getBoundingClientRect().top < 0)
                  section.current!.scrollIntoView();
              }}
            >
              {category}
            </button>
          ))}
        </div>
        <div className="post-grid" key={active}>
          {posts.map((post, i) => (
            <PostCard key={post.slug} post={post} featured={i === 0} />
          ))}
        </div>
      </section>
    </>
  );
}
