import { useId, useState } from "react";
import { Button, DateText, Icon, IconButton, Money, TextLink } from "@paryatech/ui";
import { createFormatters } from "@paryatech/format";
import type { PlannerProposal } from "./direction-model";
import type { Service } from "./model";
import { CustomerPhotoViewer, PhotoCredit } from "./customer-photo-viewer";
import { publicTravellerFeedback, publicTravellerPhotos, type TravellerFeedback, type TravellerPhoto, type TravellerReview } from "./traveller-feedback";
import "./traveller-review-showcase.css";

const format = createFormatters();
const reviewsPerPage = 2;

type RatedService = {
  service: Service & { pricePending?: boolean };
  feedback: TravellerFeedback;
  day: number;
};

export function TravellerRating({ feedback }: { feedback: TravellerFeedback }) {
  const ratingLabel = feedback.count === 1 ? "rating" : "ratings";
  return (
    <span className="traveller-score" role="img" aria-label={`${feedback.score.toFixed(1)} out of 5 from ${feedback.count} ${ratingLabel}`}>
      <Icon name="star" size="sm" />
      <strong>{feedback.score.toFixed(1)}</strong>
      <span>({format.number(feedback.count)} {ratingLabel})</span>
    </span>
  );
}

function Highlight({ entry, reviewsId, onReviews }: {
  entry: RatedService;
  reviewsId: string;
  onReviews: (key: string) => void;
}) {
  const { service, feedback, day } = entry;
  const type = service.type === "Experience" ? "Activity" : service.type === "Transfer" ? "Transport" : service.type;
  return (
    <article className="traveller-view__card">
      {service.image && <div className="traveller-view__card-media">
        <img src={service.image} alt="" decoding="async" loading="lazy"
          onError={(event) => { event.currentTarget.hidden = true; }} />
      </div>}
      <div className="traveller-view__card-content">
        <p className="traveller-view__card-meta">{type} <span>Day {day}</span></p>
        <h3>{service.title}</h3>
        <TravellerRating feedback={feedback} />
        {feedback.source && <p className="traveller-view__review-source">{feedback.source}</p>}
        <div className="traveller-view__card-footer">
          {service.optional ? <span>Optional · {service.pricePending ? "Price to be confirmed" : <Money value={service.price} />}</span>
            : <span>Included in your trip</span>}
          {feedback.reviews.length > 0 && <TextLink href={`#${reviewsId}`} onClick={() => onReviews(service.id)}
            aria-label={`Read reviews for ${service.title}`}>Read reviews</TextLink>}
        </div>
      </div>
    </article>
  );
}

function TravellerGallery({ photos }: { photos: TravellerPhoto[] }) {
  const titleId = useId();
  const [selected, setSelected] = useState<string>();
  if (!photos.length) return null;

  return (
    <section className="traveller-view__photos" aria-labelledby={titleId}>
      <h2 id={titleId}>Traveller photos</h2>
      {photos.some(({ sample }) => sample) && <p className="traveller-view__sample">Example traveller photos</p>}
      <div className="traveller-view__photo-grid">
        {photos.map((item) => <figure key={item.src}>
          <button type="button" className="traveller-view__photo-tile" aria-label={`View photo: ${item.caption}`}
            onClick={() => setSelected(item.src)}>
            <img src={item.src} alt="" loading="lazy" decoding="async" />
          </button>
          <figcaption>{item.caption}<PhotoCredit photo={item} /></figcaption>
        </figure>)}
      </div>
      <CustomerPhotoViewer photos={photos} selected={selected} onSelect={setSelected} />
    </section>
  );
}

function QuoteCard({ review, entry }: { review: TravellerReview; entry: RatedService }) {
  const { service, feedback } = entry;
  return (
    <article className="traveller-view__quote-card">
      <div className="traveller-view__reviewer">
        <span className="traveller-view__reviewer-icon" aria-hidden="true"><Icon name="user" size="sm" /></span>
        <div>
          <strong>{review.author}</strong>
          <p>{review.party}{review.party && review.visitedOn ? " · " : null}
            {review.visitedOn && <DateText value={review.visitedOn} />}
          </p>
        </div>
        <span className="traveller-view__review-score"><Icon name="star" size="sm" /> {review.score.toFixed(1)} / 5</span>
      </div>
      <blockquote>{review.comment}</blockquote>
      <p className="traveller-view__review-source">{service.title}{feedback.source && ` · ${feedback.source}`}</p>
    </article>
  );
}

export function TravellerReviewShowcase({ proposal, id }: { proposal: PlannerProposal; id: string }) {
  const headingsId = useId();
  const reviewsId = useId();
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const photos = publicTravellerPhotos(proposal.travellerPhotos, true);
  const entries: RatedService[] = proposal.days.flatMap(({ services }, day) =>
    services.flatMap((service) => {
      const feedback = publicTravellerFeedback(service.travellerFeedback);
      return feedback ? [{ service, feedback, day: day + 1 }] : [];
    }),
  );
  if (!entries.length && !photos.length) return null;

  const reviewed = entries.filter(({ feedback }) => feedback.reviews.length > 0);
  const filterOptions = [{ value: "all", label: "All services" },
    ...reviewed.map(({ service }) => ({ value: `service:${service.id}`, label: service.title }))];
  const reviews = reviewed.flatMap((entry) =>
    entry.feedback.reviews.map((review) => ({ review, entry, key: `${entry.service.id}:${review.id}` })),
  );
  const currentFilter = filterOptions.some(({ value }) => value === filter) ? filter : "all";
  const filtered = reviews.filter(({ entry }) => currentFilter === "all" || currentFilter === `service:${entry.service.id}`);
  const pageCount = Math.max(1, Math.ceil(filtered.length / reviewsPerPage));
  const pageIndex = Math.min(page, pageCount - 1);
  const offset = pageIndex * reviewsPerPage;
  const visible = new Set(filtered.slice(offset, offset + reviewsPerPage).map(({ key }) => key));
  const changeFilter = (value: string) => { setFilter(value); setPage(0); };

  return (
    <div className="traveller-view__showcase" id={id}>
      {entries.length > 0 && <section aria-labelledby={headingsId} className="traveller-view__highlights">
        <h2 id={headingsId}>Traveller-rated highlights</h2>
        {entries.some(({ feedback }) => feedback.sample) && <p className="traveller-view__sample">Example ratings and reviews</p>}
        <div className="traveller-view__cards">
          {[...entries].sort((a, b) => b.feedback.score - a.feedback.score || b.feedback.count - a.feedback.count).slice(0, 3).map((entry) => <Highlight key={entry.service.id} entry={entry} reviewsId={reviewsId}
            onReviews={(serviceId) => changeFilter(`service:${serviceId}`)} />)}
        </div>
      </section>}
      {reviews.length > 0 && <section id={reviewsId} className="traveller-view__reviews" aria-labelledby={`${reviewsId}-title`} tabIndex={-1}>
        <h2 id={`${reviewsId}-title`}>What travellers say</h2>
        <div className="traveller-view__filter" role="group" aria-label="Filter reviews by service">
          {filterOptions.map(({ value, label }) => <Button key={value} size="xs"
            variant={currentFilter === value ? "brand" : "secondary"}
            aria-pressed={currentFilter === value} onClick={() => changeFilter(value)}>{label}</Button>)}
        </div>
        <div className="traveller-view__quotes">
          {reviews.map(({ review, entry, key }) => <div key={key} data-hidden-review={visible.has(key) ? undefined : true}>
            <QuoteCard review={review} entry={entry} />
          </div>)}
        </div>
        <div className="traveller-view__pager">
          <span role="status">{offset + 1}–{Math.min(offset + reviewsPerPage, filtered.length)} of {filtered.length} review excerpts</span>
          <div>
            <IconButton icon="arrow-left" label="Previous reviews" tooltip={false} disabled={pageIndex === 0} onClick={() => setPage(pageIndex - 1)} />
            <IconButton icon="arrow-right" label="Next reviews" tooltip={false} disabled={pageIndex + 1 === pageCount} onClick={() => setPage(pageIndex + 1)} />
          </div>
        </div>
      </section>}
      <TravellerGallery photos={photos} />
    </div>
  );
}
