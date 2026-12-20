/**
 * V4 · M (fix pass 1): the words the customer page puts on each day's lead photo, so the builder's hero caption
 * never disagrees with the customer view. It runs the customer page's own itinerary (same document, layout, photo
 * credits and selected option as the live view), because the customer caption depends on more than the photo: a
 * photo the cover also uses is captioned with the place instead of its credit label.
 */
import { readBrandKit } from "../../brand/brand-storage";
import { customerItinerary } from "../customer/customer-itinerary";
import { customerPreviewLayout } from "../customer-preview-layouts";
import { journeyPhotos } from "../example-journey-atlas";
import { customerDocument, quoteFor } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { library } from "../v4l/library";
import { heroCaption } from "./m-timeline-model";

const variants = { "trip-guide": "guide", "heritage-atlas": "heritage", "journey-rajasthan": "rajasthan", "journey-bali": "bali" } as const;
const noop = () => {};

/** Day id → the customer page's caption for that day's lead photo (when it leads with that photo). */
export function customerLeadCaptions(p: OperationalProposal, layout: OperationalProposal["customerLayout"], tierId?: string): Map<string, { src: string; caption: string }> {
  const doc = customerDocument(p, layout);
  const options = doc.tiers;
  const tier = options?.find(({ id }) => id === tierId) ?? options?.find(({ recommended }) => recommended) ?? options?.[0];
  const trip = customerItinerary(doc, doc.brandKit ?? readBrandKit(), quoteFor(p).complete, journeyPhotos, "", variants[customerPreviewLayout(layout)],
    undefined, options ? { tier, locked: false, onTierSelect: noop, onFamilySelect: noop } : undefined);
  const captions = new Map<string, { src: string; caption: string }>();
  trip.days.forEach((day, index) => {
    const lead = day.pictures[0];
    const id = p.days[index]?.id;
    if (id && lead?.kind === "photo") captions.set(id, { src: lead.src, caption: lead.caption });
  });
  return captions;
}

/** The small line under the big place name: the customer caption without repeating the place (none when it is the place). */
export function heroLine(place: string, photo: string | undefined, customer: { src: string; caption: string } | undefined, area?: string): string | undefined {
  const line = !photo || !customer || customer.src !== photo ? heroCaption(photo, place, journeyPhotos, area)
    : heroCaption(photo, place, [{ src: photo, label: customer.caption }], area);
  // Critic r2 #7: a photo the cover also uses is captioned with the place on the customer page; under the big place
  // name the builder names what the photo shows instead (Day 1: "Hawa Mahal"), from the library it came from.
  if (photo && (!line || line === area)) return library.find(({ image }) => image === photo)?.name ?? line;
  return line;
}
