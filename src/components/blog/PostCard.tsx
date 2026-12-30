import Image from "next/image";
import Link from "next/link";
import { postImage } from "@/data/blog-images";
import type { Article, ArticleSection } from "@/data/types";

export function readingTime(sections: ArticleSection[]) {
  const words = sections.reduce(
    (acc, s) => acc + s.body.split(/\s+/).length,
    0,
  );
  return Math.max(1, Math.ceil(words / 200));
}

export function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export interface PostCardProps {
  post: Article;
  priority?: boolean;
  as?: "h2" | "h3";
  showTagline?: boolean;
}

export default function PostCard({
  post,
  priority = false,
  as: Heading = "h2",
  showTagline = false,
}: PostCardProps) {
  return (
    <article className="post-card">
      <Image
        src={postImage(post)}
        alt=""
        width={800}
        height={500}
        sizes="(max-width: 860px) 100vw, 430px"
        priority={priority}
      />
      <Heading>
        <Link href={`/blog/${post.slug}`} className="cover-link">
          {post.title}
        </Link>
      </Heading>
      {showTagline && <p>{post.tagline}</p>}
      <p>
        <time dateTime={post.published}>{formatDate(post.published)}</time>,{" "}
        {readingTime(post.sections)} min read
      </p>
    </article>
  );
}
