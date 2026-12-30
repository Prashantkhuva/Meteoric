import type { ReviewRow, Testimonial } from "./types";

/**
 * Approved reviews live in Supabase (`reviews` table) and are loaded with
 * getApprovedReviews() from `@/lib/actions`. This module maps a row for display.
 */

/** Clients sometimes type their own quote marks around the whole review. */
function stripOuterQuotes(text: string) {
  const trimmed = text.trim();
  const inner = trimmed.match(/^["“]([^"“”]*)["”]$/);
  return inner ? inner[1].trim() : trimmed;
}

/** Maps a raw review row to the display testimonial. Single mapping point. */
export function mapReviewRow(row: ReviewRow): Testimonial {
  return {
    quote: stripOuterQuotes(row.content),
    author: row.name,
    role: row.role ?? undefined,
    project: row.project ?? undefined,
    rating: row.rating,
    company: row.company ?? undefined,
    isVerified: row.is_verified ?? undefined,
    createdAt: row.created_at ?? undefined,
  };
}
