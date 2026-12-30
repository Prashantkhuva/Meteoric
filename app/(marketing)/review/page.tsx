import { pageMetadata } from "@/lib/seo/config";
import ReviewForm from "@/components/sections/ReviewForm";
import "@/components/sections/sections.css";

/**
 * The link we send to clients. Kept out of search: noindex here, and not in sitemapRoutes, menus or llms files.
 * Do not block it in robots.txt: a blocked page can still be listed, because its noindex is never read.
 */
export const metadata = {
  ...pageMetadata({
    title: "Leave a Review",
    description: "Worked with Meteoric? Tell us how it went.",
    path: "/review",
  }),
  robots: { index: false, follow: false },
};

export default function ReviewPage() {
  return (
    <div className="wrap-page review-page">
      <header className="page-head">
        <h1>How was it working with us?</h1>
        <p>
          Tell us in your own words. It takes about two minutes, and it helps
          other businesses decide.
        </p>
      </header>
      <ReviewForm />
    </div>
  );
}
