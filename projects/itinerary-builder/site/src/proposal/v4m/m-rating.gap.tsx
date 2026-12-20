// DS-GAP: the DS has no rating display. A hotel's guest rating reads best the way travellers already know it — five
// dots, filled, half or empty, with the score and the review count beside them (TripAdvisor's grammar), in the
// brand teal. Read-only; the whole rating has one accessible name. Proposed DS addition: `RatingDots` in `data`.
import { createFormatters } from "@paryatech/format";

const format = createFormatters();

/** Each of the five dots: 1 = full, 0.5 = half, 0 = empty. Rounds to the nearest half. */
export function ratingDots(rating: number): (0 | 0.5 | 1)[] {
  const halves = Math.round(Math.max(0, Math.min(5, rating)) * 2);
  return Array.from({ length: 5 }, (_, i) => (halves >= (i + 1) * 2 ? 1 : halves === i * 2 + 1 ? 0.5 : 0));
}

export function RatingDots({ rating, reviews }: { rating: number; reviews?: number }) {
  const label = `Rated ${rating.toFixed(1)} out of 5${reviews ? ` from ${format.number(reviews)} reviews` : ""}`;
  return <span className="mt-rating" role="img" aria-label={label}>
    <span className="mt-rating-score" aria-hidden="true">{rating.toFixed(1)}</span>
    <span className="mt-rating-dots" aria-hidden="true">
      {ratingDots(rating).map((fill, i) => <span key={i} className="mt-rating-dot" data-fill={fill === 1 ? "full" : fill ? "half" : undefined} />)}
    </span>
    {reviews ? <span className="mt-rating-count" aria-hidden="true">({format.number(reviews)})</span> : null}
  </span>;
}
