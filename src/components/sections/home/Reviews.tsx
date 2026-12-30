import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import { clientProjects } from "@/data/home";
import type { Testimonial } from "@/data/types";
import LeaveReview from "./LeaveReview";
import ReviewRail from "./ReviewRail";

const plain = (name = "") => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The client website this review is about, found by company name. */
const projectOf = ({ company }: Testimonial) =>
  clientProjects.find(({ name }) => plain(company).startsWith(plain(name)));

/** All approved reviews, newest first, word for word. The row grows with every new review. */
export default function Reviews({ reviews }: { reviews: Testimonial[] }) {
  return (
    <section id="reviews" className="page-section">
      <ReviewRail title={reviews.length > 0 ? "What clients say" : undefined}>
        {reviews.map((review) => {
          const project = projectOf(review);
          const long = review.quote.length > 320;
          return (
            <figure
              key={`${review.author}-${review.createdAt}`}
              className={long ? "is-long" : undefined}
              style={
                project &&
                ({
                  "--panel": project.background,
                  "--panel-text": project.color,
                } as CSSProperties)
              }
            >
              <div
                className="review-stars"
                role="img"
                aria-label={`${review.rating} out of 5 stars`}
              >
                {Array.from({ length: review.rating }, (_, i) => (
                  <Star key={i} size={20} fill="currentColor" />
                ))}
              </div>
              <blockquote>{review.quote}</blockquote>
              <figcaption>
                <div>
                  <strong>{review.author}</strong>
                  <span>
                    {[review.role, review.company].filter(Boolean).join(", ")}
                  </span>
                </div>
                {project && (
                  <Link
                    href={project.caseHref}
                    aria-label={`See the project: ${project.name}`}
                  >
                    See the project
                  </Link>
                )}
              </figcaption>
              {project && !long && (
                <Image
                  src={`/images/clients/${project.id}.jpg`}
                  alt=""
                  width={1440}
                  height={900}
                  sizes="(max-width: 860px) 84vw, 540px"
                />
              )}
            </figure>
          );
        })}
        <LeaveReview />
      </ReviewRail>
    </section>
  );
}
