"use client";

import { useState } from "react";
import PostCard from "@/components/blog/PostCard";
import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import PageHead from "@/components/sections/PageHead";
import { blogPosts } from "@/data/blog-posts";
import type { Article } from "@/data/types";

const categories = ["All", "SaaS", "Web Dev", "SEO", "Design", "Startup"];

const categoryMap: Record<string, (p: Article) => boolean> = {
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

export default function BlogContent({ crumbs }: { crumbs: BreadcrumbItem[] }) {
  const [active, setActive] = useState("All");
  const posts = blogPosts.filter(categoryMap[active]);

  return (
    <>
      <PageHead
        crumbs={crumbs}
        title="Blog"
        lead="Notes on building products that convert — written by the founder from real shipped work. No fluff, no filler."
      >
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            aria-pressed={active === category}
            onClick={() => setActive(category)}
            className={`btn-brand ${active === category ? "" : "is-light"}`}
          >
            {category}
          </button>
        ))}
      </PageHead>
      <div className="wrap-page post-grid">
        {posts.map((post, i) => (
          <PostCard key={post.slug} post={post} priority={i < 3} />
        ))}
      </div>
    </>
  );
}
