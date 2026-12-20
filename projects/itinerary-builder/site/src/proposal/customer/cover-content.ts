import type { PlannerProposal } from "../direction-model";
import type { CustomerPreviewLayout } from "../customer-preview-layouts";
import { publicMediaUrl } from "./customer-data";

export interface CoverPhoto {
  src: string;
  alt: string;
  focus: { x: number; y: number };
}
export interface CoverContent {
  title: string;
  highlight?: string;
  intro: string;
  place?: string;
  photos: CoverPhoto[];
}
export type CoverField = keyof CoverContent;
export interface CoverDraft extends CoverContent {
  edited: CoverField[];
}
export const coverSlots: Record<CustomerPreviewLayout, number> = {
  "trip-guide": 1, "heritage-atlas": 1, "journey-rajasthan": 3, "journey-bali": 1,
};
export const centerFocus = { x: .5, y: .5 };
export const coverIntroLimit = 220;
export const objectPosition = ({ x, y }: CoverPhoto["focus"]) => x * 100 + "% " + y * 100 + "%";
export const coverText = (value: string, max: number) => value.replace(/[\r\n]+/g, " ").trim().slice(0, max);

export function highlightRange(title: string, highlight?: string) {
  if (!highlight?.trim()) return;
  const word = highlight.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp("(?<![\\p{L}\\p{N}])" + word + "(?![\\p{L}\\p{N}])", "iu").exec(title);
  if (match) return { start: match.index, end: match.index + match[0].length };
}

export function coverPhotoUrl(value: unknown) {
  return publicMediaUrl(value) ?? (typeof value === "string" && value.length <= 1_500_000 &&
    /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/i.test(value) ? value : undefined);
}

export function publicCoverPhotos(photos: CoverPhoto[]): CoverPhoto[] {
  const clamp = (position: number | undefined) => Number.isFinite(position) ? Math.max(0, Math.min(1, position!)) : .5;
  return photos.slice(0, 3).flatMap((photo) => {
    const src = coverPhotoUrl(photo?.src);
    return src && typeof photo.alt === "string" ? [{
      src, alt: coverText(photo.alt, 120), focus: { x: clamp(photo.focus?.x), y: clamp(photo.focus?.y) },
    }] : [];
  });
}

export function suggestCover(proposal: PlannerProposal, photos: { src: string; caption: string }[]): CoverDraft {
  const title = coverText(proposal.title.replace(/\s*(?:[-–—·]\s*)?\d+\s*(?:N\s*\/\s*\d+\s*D|nights?|days?)\s*$/i, ""), 60) ||
    coverText(proposal.destination.split(",")[0] || proposal.days[0]?.location || "", 60);
  const split = title.indexOf(", ");
  const intro = coverText(proposal.intro, 10000);
  const lead = intro.slice(0, coverIntroLimit);
  const end = [...lead.matchAll(/[.!?](?=\s|$)/g)].at(-1)?.index;
  return {
    title, highlight: split >= 0 ? coverText(title.slice(split + 2), 30) : "",
    intro: intro.length > coverIntroLimit && end !== undefined ? lead.slice(0, end + 1) : lead,
    place: coverText(proposal.destination, 40),
    photos: photos.slice(0, 3).map(({ src, caption }) => ({ src, alt: coverText(caption, 120), focus: centerFocus })),
    edited: [],
  };
}

export function resolvedCover(suggested: CoverDraft, saved?: CoverDraft): CoverDraft {
  if (!saved) return suggested;
  const use = (key: CoverField) => saved.edited.includes(key);
  return {
    title: use("title") ? saved.title : suggested.title,
    highlight: use("highlight") ? saved.highlight : suggested.highlight,
    intro: use("intro") ? saved.intro : suggested.intro,
    place: use("place") ? saved.place : suggested.place,
    photos: use("photos") ? publicCoverPhotos(saved.photos) : suggested.photos,
    edited: saved.edited,
  };
}

export function coverDocument(proposal: PlannerProposal, cover: CoverContent): PlannerProposal {
  const title = coverText(cover.title, 60) || proposal.title;
  const highlight = coverText(cover.highlight ?? "", 30);
  return {
    ...proposal, title, coverHighlight: highlightRange(title, highlight) ? highlight : "",
    intro: coverText(cover.intro, coverIntroLimit), destinationLine: coverText(cover.place ?? "", 40),
    coverPhotos: publicCoverPhotos(cover.photos),
  };
}
