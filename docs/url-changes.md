# URL / route changes log

Track every indexed URL that is renamed, merged, or removed. Add the redirects
at the end (in `next.config.mjs` `redirects()`), then update `public/llms*.txt`,
sitemap, `scripts/submit-indexnow.mjs`, and Search Console.

Rules for the final redirect pass:

- Use `permanent: true` (308) and point to the FINAL destination, never a chain.
- Existing redirects whose destination is renamed must be re-pointed
  (see "Existing redirects to re-point").

## Changed routes (redirect required)

| Old URL         | New URL | Date       | Reason                                                                                          |
| --------------- | ------- | ---------- | ----------------------------------------------------------------------------------------------- |
| `/case-studies` | `/work` | 2026-12-30 | Merged into Work (rebrand). Page deleted on the rebrand branch: the redirect must ship with it. |

## Candidates (not changed yet, decision pending)

| URL                                                                                                 | Idea                                                     | Risk                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/blog/how-to-scope-a-saas-prototype-to-ship-in-weeks`                                              | Drop "ship in weeks" from slug/title (no real timelines) | Slug is referenced in ~15 places (blog-posts.ts, topic-clusters.ts, blog-images.js, blog-og.js incl. OG image file name, llms\*.txt, submit-indexnow.mjs, postService map). Also the target of an existing redirect. |
| `/saas-mvp-development`, `/services/saas-development` (and the other intent vs `/services/*` pairs) | Consolidate duplicates                                   | Kept both; handled with positioning and internal links instead of redirects.                                                                                                                                         |

## Existing redirects to re-point if their target is renamed

- `/blog/building-a-saas-prototype-in-3-weeks-a-case-study` -> `/blog/how-to-scope-a-saas-prototype-to-ship-in-weeks`
