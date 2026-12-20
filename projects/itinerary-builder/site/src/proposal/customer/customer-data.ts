import type { PlannerDay } from "../direction-model";

export interface DayMedia {
  kind: "photo" | "video";
  src: string;
  poster?: string;
  caption?: string;
  durationS?: number;
  credit?: string;
}

export interface PastGuestPhoto {
  src: string;
  alt: string;
  place: string;
  firstName?: string;
  month?: string;
  consent: true;
  sample?: true;
}

export function publicMediaUrl(value: unknown) {
  return typeof value === "string" && value.length <= 2000 &&
    /^(?:https?:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]+)$/i.test(value) ? value : undefined;
}

function publicText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) || undefined : undefined;
}

export function publicDayMedia(value: unknown): DayMedia[] {
  const media = new Map<string, DayMedia>();
  if (!Array.isArray(value)) return [];
  for (const raw of value.slice(0, 60)) {
    const src = publicMediaUrl(raw?.src);
    if (!src || (raw.kind !== "photo" && raw.kind !== "video") || media.has(src)) continue;
    media.set(src, {
      kind: raw.kind, src, poster: publicMediaUrl(raw.poster),
      caption: publicText(raw.caption, 180), credit: publicText(raw.credit, 140),
      durationS: typeof raw.durationS === "number" && raw.durationS > 0 && raw.durationS < 86400 ? Math.round(raw.durationS) : undefined,
    });
  }
  return [...media.values()];
}

export function migratedDayMedia(day: Pick<PlannerDay, "media" | "gallery">): DayMedia[] {
  return publicDayMedia(day.media ?? (Array.isArray(day.gallery) ? day.gallery.map((src) => ({ kind: "photo", src })) : []));
}

export function publicPastGuests(value: unknown): PastGuestPhoto[] {
  const photos = new Map<string, PastGuestPhoto>();
  if (!Array.isArray(value)) return [];
  for (const raw of value.slice(0, 40)) {
    const src = publicMediaUrl(raw?.src);
    const alt = publicText(raw?.alt, 180);
    const place = publicText(raw?.place, 100);
    if (!src || !alt || !place || raw.consent !== true || photos.has(src)) continue;
    photos.set(src, { src, alt, place, consent: true, firstName: publicText(raw.firstName, 60), month: publicText(raw.month, 20),
      ...(raw.sample === true ? { sample: true as const } : {}) });
  }
  return [...photos.values()];
}
