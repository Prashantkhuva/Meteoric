import type { Article } from "./types";

/** One symbol in `public/images/blog/drawings-1.svg`. */
export type Drawing =
  | "bars"
  | "blocks"
  | "checklist"
  | "code"
  | "coins"
  | "cup"
  | "database"
  | "door"
  | "funnel"
  | "gear"
  | "layers"
  | "people"
  | "phone"
  | "pin"
  | "screen"
  | "search"
  | "shop"
  | "spring"
  | "steps"
  | "windows";

/** The drawing says what the article is about. New articles without an entry get `screen`. */
const drawings: Record<string, Drawing> = {
  "nextjs-seo-guide": "search",
  "no-code-vs-custom-development": "blocks",
  "what-is-a-saas-development-agency": "people",
  "saas-mvp-development-cost": "coins",
  "freelance-vs-agency-vs-in-house": "people",
  "how-much-does-it-cost-to-build-a-web-app": "coins",
  "mongodb-schema-design-for-saas-billing": "database",
  "how-to-build-a-saas-mvp-step-by-step-guide": "steps",
  "mongodb-vs-postgresql-for-saas": "database",
  "gsap-vs-framer-motion-production-guide": "spring",
  "supabase-vs-firebase-2026-comparison": "database",
  "nextjs-vs-remix-2026-comparison": "code",
  "what-is-a-web-development-agency": "people",
  "how-much-does-a-startup-website-cost": "coins",
  "how-to-scope-a-saas-prototype-to-ship-in-weeks": "steps",
  "the-meteoric-guide-to-choosing-your-tech-stack": "layers",
  "how-to-choose-a-web-development-agency": "checklist",
  "react-vs-nextjs-for-startup-websites": "code",
  "how-to-implement-aeo-answer-engine-optimization-for-saas": "search",
  "why-visitors-leave-your-website-issues-and-solutions": "door",
  "high-converting-landing-page-structure-for-saas": "layers",
  "long-tail-seo-strategy-for-funded-startups": "bars",
  "ai-search-optimization-how-to-get-cited-by-chatgpt": "phone",
  "conversion-focused-web-design-beyond-pretty-ui": "funnel",
  "startup-seo-on-a-budget-what-to-do-first": "bars",
  "complete-website-audit-checklist-for-startups": "checklist",
  "cafe-restaurant-website-design-gujarat": "cup",
  "restaurant-local-seo-photography-guide": "pin",
  "landing-page-vs-website-what-startups-need-first": "windows",
  "how-much-does-a-landing-page-cost": "coins",
  "website-redesign-or-fix-what-to-change-first": "gear",
  "what-does-a-small-business-website-need": "shop",
  "startup-landing-page-examples-patterns-worth-copying": "screen",
};

export const postDrawing = (slug: string): Drawing =>
  drawings[slug] ?? "screen";

/** What a list of articles needs. Keeps the full article text out of the browser. */
export interface PostSummary {
  slug: string;
  title: string;
  tagline: string;
  published: string;
  tags: string[];
  minutes: number;
  drawing: Drawing;
}

export const summarize = (post: Article): PostSummary => ({
  slug: post.slug,
  title: post.title,
  tagline: post.tagline,
  published: post.published,
  tags: post.tags,
  minutes: readingTime(post.sections),
  drawing: postDrawing(post.slug),
});

export function readingTime(sections: Article["sections"]) {
  const words = sections.reduce(
    (acc, s) => acc + s.body.split(/\s+/).length,
    0,
  );
  return Math.max(1, Math.ceil(words / 200));
}
