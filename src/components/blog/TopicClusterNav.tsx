import Link from "next/link";
import { blogPosts } from "@/data/blog-posts";
import { getClusterForSlug } from "@/data/topic-clusters";

/** Series box: links a post to its cluster hub, siblings, and service page. */
export default function TopicClusterNav({ slug }: { slug: string }) {
  const cluster = getClusterForSlug(slug);
  if (!cluster) return null;

  const items = [cluster.hub, ...cluster.members]
    .map((s) => blogPosts.find((p) => p.slug === s && p.draft !== true))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (items.length < 2) return null;

  return (
    <nav aria-label={`${cluster.name} guide series`} className="series">
      <p>Guide series</p>
      <h2>{cluster.name}</h2>
      <ol>
        {items.map((post) => {
          const label = post.seoTitle || post.title;
          return (
            <li key={post.slug}>
              {post.slug === slug ? (
                <strong aria-current="page">{label} (you are here)</strong>
              ) : (
                <Link href={`/blog/${post.slug}`} className="text-link">
                  {label}
                  {post.slug === cluster.hub && " (start here)"}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      <Link href={cluster.service.href} className="btn-brand">
        {cluster.service.label} with Meteoric
      </Link>
    </nav>
  );
}
