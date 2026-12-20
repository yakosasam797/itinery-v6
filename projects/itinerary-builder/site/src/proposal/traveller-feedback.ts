export interface TravellerReview {
  id: string;
  author: string;
  score: number;
  comment: string;
  visitedOn?: string;
  party?: string;
}

export interface TravellerFeedback {
  score: number;
  count: number;
  source?: string;
  sample?: boolean;
  reviews: TravellerReview[];
}

export interface TravellerPhoto {
  src: string;
  caption: string;
  credit?: string;
  creditUrl?: string;
  sample?: boolean;
}

function fields(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? value as Record<string, unknown> : undefined;
}

function text(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function rating(value: unknown): value is number {
  return typeof value === "number" && value >= 1 && value <= 5;
}

export function publicTravellerFeedback(value: unknown): TravellerFeedback | undefined {
  const raw = fields(value);
  if (!raw || !rating(raw.score) || typeof raw.count !== "number" || !Number.isSafeInteger(raw.count) || raw.count < 1) return;

  const reviews: TravellerReview[] = [];
  for (const entry of Array.isArray(raw.reviews) ? raw.reviews.slice(0, 20) : []) {
    const review = fields(entry);
    if (!review || !rating(review.score)) continue;
    const id = text(review.id, 128), author = text(review.author, 80), comment = text(review.comment, 1200);
    if (!id || !author || !comment || reviews.some((item) => item.id === id)) continue;
    const visitedOn = text(review.visitedOn, 10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(visitedOn) ? new Date(visitedOn + "T00:00:00Z") : undefined;
    const party = text(review.party, 60);
    reviews.push({
      id, author, score: review.score, comment,
      ...(date && Number.isFinite(+date) && date.toISOString().slice(0, 10) === visitedOn && { visitedOn }),
      ...(party && { party }),
    });
    if (reviews.length === raw.count) break;
  }
  const source = text(raw.source, 100);
  return { score: raw.score, count: raw.count, reviews, ...(source && { source }), ...(raw.sample === true && { sample: true }) };
}

export function publishableTravellerFeedback(value: unknown) {
  const feedback = publicTravellerFeedback(value);
  return feedback?.sample ? undefined : feedback;
}

export function publicTravellerPhotos(value: unknown, includeSamples = false): TravellerPhoto[] {
  if (!Array.isArray(value)) return [];
  const photos: TravellerPhoto[] = [];
  for (const item of value.slice(0, 20)) {
    const raw = fields(item);
    if (!raw || (raw.sample === true && !includeSamples)) continue;
    const src = text(raw.src, 2000), caption = text(raw.caption, 180);
    if (!caption || !/^(https?:\/\/[^\s]+|\/(?![\/\\])[^\s\\]+)$/i.test(src) || photos.some((photo) => photo.src === src)) continue;
    const credit = text(raw.credit, 100), creditUrl = text(raw.creditUrl, 1000);
    photos.push({ src, caption, ...(credit && { credit }),
      ...(/^https?:\/\/[^\s]+$/i.test(creditUrl) && { creditUrl }), ...(raw.sample === true && { sample: true }) });
  }
  return photos;
}
