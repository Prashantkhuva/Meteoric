import type { Testimonial } from "@/data/types";
import LeaveReview from "./LeaveReview";

/** Newest approved reviews, word for word. The newest one gets the wide card. */
export default function Reviews({ reviews }: { reviews: Testimonial[] }) {
  return (
    <section id="reviews" className="wrap-page home-section">
      {reviews.length > 0 && (
        <>
          <div className="home-head">
            <h2>What clients say</h2>
          </div>
          <div className="home-reviews">
            {reviews.map((review) => (
              <figure key={`${review.author}-${review.createdAt}`}>
                <blockquote>{review.quote}</blockquote>
                <figcaption>
                  <strong>{review.author}</strong>
                  <span>
                    {[review.role, review.company].filter(Boolean).join(", ")}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
      <LeaveReview />
    </section>
  );
}
