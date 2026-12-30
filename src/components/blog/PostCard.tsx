import Link from "next/link";
import type { PostSummary } from "@/data/blog-summary";
import PostDrawing from "./PostDrawing";

export function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export interface PostCardProps {
  post: PostSummary;
  /** The large black card at the top of the blog. */
  featured?: boolean;
  as?: "h2" | "h3";
}

export default function PostCard({
  post,
  featured = false,
  as: Heading = "h2",
}: PostCardProps) {
  return (
    <article className={`post-card ${featured ? "is-featured" : ""}`}>
      <PostDrawing name={post.drawing} />
      <div>
        <Heading>
          <Link href={`/blog/${post.slug}`} className="cover-link">
            {post.title}
          </Link>
        </Heading>
        {featured && <p className="post-tagline">{post.tagline}</p>}
        <p>
          <time dateTime={post.published}>{formatDate(post.published)}</time>,{" "}
          <span className="whitespace-nowrap">{post.minutes} min read</span>
        </p>
      </div>
    </article>
  );
}
