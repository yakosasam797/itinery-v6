/**
 * V4 · M timeline model (designer feedback 2026-11-27, L round 5): every day is one vertical timeline holding every
 * kind of item — places, activities, stays, meals, flights, transport and notes — in the order the day happens. The
 * category tabs filter the same day-grouped timeline to one kind. Pure functions; unit-tested in `v4m.test.ts`.
 *
 * Order within a day:
 * 1. An untimed flight leads the day (it is usually what the airport pickup meets).
 * 2. Timed items: the day plan's timed lines in their saved order (places and the activities, meals, transfers and
 *    flights linked to a line; the plan is kept in time order as items are added, and "Move earlier / later"
 *    reorders it), with services that have no plan line slotted in by time, before the first item that starts later.
 * 3. Items without a time, after every timed item, in the order they were added (fix pass 1: an untimed place no
 *    longer lands wherever its plan line happened to sit). Each shows "Add time".
 * 4. Tonight's stay (it may have started on an earlier day).
 * 5. The note for the customer, then the team note (never shown to the customer).
 */
import { findItineraryStay } from "../v4q/catalogue";
import type { PlannerDay } from "../direction-model";
import type { Service } from "../model";
import type { NightStay } from "../v4j/j-model";
import type { LTab } from "../v4l/l-day-model";

/** M's filters: L's kinds plus Places (designer 2026-11-28: Services › Stays · Places · Activities · Meals · Transport · Notes). */
export type MFilterTab = LTab | "places";

export type MKind = "place" | "activity" | "stay" | "meal" | "flight" | "transport" | "note" | "team-note";

export interface MItem {
  /** Stable React key. */
  key: string;
  kind: MKind;
  /** "HH:MM" or "". */
  time: string;
  /** The plan line this item lives on (places, linked services, the customer note). */
  lineId?: string;
  service?: Service;
  /** Stays: which night of how many, and the day the stay started (0-based) when it continues an earlier one. */
  stay?: { night: number; nights: number; checkIn: number };
  /** Notes: the text. */
  text?: string;
}

/** The kind a service shows as in the timeline. Types the builder does not name (e.g. "Extra") read as activities. */
export function kindOfService(service: Pick<Service, "type">): MKind {
  switch (service.type) {
    case "Place": return "place";
    case "Stay": return "stay";
    case "Flight": return "flight";
    case "Transfer": case "Train": case "Ferry": return "transport";
    case "Meal": return "meal";
    default: return "activity";
  }
}

/** The kinds each category tab shows. Day plan shows everything. */
export const kindsOfTab: Record<Exclude<MFilterTab, "flights">, readonly MKind[] | "all"> = {
  itinerary: "all",
  places: ["place"],
  stay: ["stay"],
  transport: ["flight", "transport"],
  activities: ["activity"],
  meals: ["meal"],
  notes: ["note", "team-note"],
};

export function filterTimeline(items: readonly MItem[], tab: MFilterTab, separateFlights = false): MItem[] {
  const kinds = separateFlights && tab === "flights" ? ["flight"]
    : separateFlights && tab === "transport" ? ["transport"]
    : kindsOfTab[tab === "flights" ? "transport" : tab];
  return kinds === "all" ? [...items] : items.filter(({ kind }) => kinds.includes(kind));
}

export interface TimelineInput {
  /** The day as the selected option sees it. */
  day: Pick<PlannerDay, "id" | "plan" | "services">;
  /** Tonight's stays (`staysByNight(view)[index]`); none on the last day. */
  tonight?: readonly NightStay[];
  /** The staff-only note for this day. */
  teamNote?: string;
}

export function dayTimeline({ day, tonight = [], teamNote }: TimelineInput): MItem[] {
  const byId = new Map(day.services.map((service) => [service.id, service]));
  const linked = new Set<string>();
  const lead: MItem[] = [];
  const timed: MItem[] = [];
  const untimed: MItem[] = [];
  let note: MItem | undefined;
  const place = (item: MItem) => (item.time ? timed : item.kind === "flight" ? lead : untimed).push(item);
  for (const line of day.plan ?? []) {
    if (line.note) { note = { key: `note-${line.id}`, kind: "note", time: "", lineId: line.id, text: line.title }; continue; }
    if (line.serviceId) {
      linked.add(line.serviceId);
      const service = byId.get(line.serviceId);
      // A line can point at a service another option doesn't have; that option simply doesn't show it.
      if (!service || service.type === "Stay") continue;
      place({ key: service.id, kind: kindOfService(service), time: service.time ?? "", lineId: line.id, service });
      continue;
    }
    place({ key: line.id, kind: "place", time: line.time ?? "", lineId: line.id });
  }
  for (const service of day.services) {
    if (service.type === "Stay" || linked.has(service.id)) continue;
    const item: MItem = { key: service.id, kind: kindOfService(service), time: service.time ?? "", service };
    if (!item.time) { place(item); continue; }
    const at = timed.findIndex((other) => other.time > item.time);
    if (at < 0) timed.push(item);
    else timed.splice(at, 0, item);
  }
  const items = [...lead, ...timed, ...untimed];
  for (const { service, night, nights, checkIn } of tonight)
    items.push({ key: `stay-${service.id}`, kind: "stay", time: "", service, stay: { night, nights, checkIn } });
  if (note) items.push(note);
  if (teamNote?.trim()) items.push({ key: `team-${day.id}`, kind: "team-note", time: "", text: teamNote.trim() });
  return items;
}

/** A stay's photo: its own, else the listed hotel's (as `stayPhoto` in L's stay card). */
function stayPhoto(service: Pick<Service, "title" | "image" | "photo">): string | undefined {
  return service.image || service.photo || findItineraryStay(service.title)?.image;
}
/** Every flight's photo unless it carries its own (designer 2026-11-28: "put images for the flight and meal"). */
export const flightPhoto = import.meta.env.BASE_URL + "proposal-media/services/aircraft.jpg";
/** The photo an item brings with it: a flight its own, else the aircraft. */
export function itemPhoto(item: MItem, day: Pick<PlannerDay, "plan">): string | undefined {
  if (item.kind === "note" || item.kind === "team-note") return undefined;
  if (item.kind === "flight") return item.service?.image || item.service?.photo || flightPhoto;
  if (item.kind === "place") return item.service?.image || day.plan?.find(({ id }) => id === item.lineId)?.image || undefined;
  if (item.kind === "stay") return item.service ? stayPhoto(item.service) : undefined;
  return item.service?.image || item.service?.photo || undefined;
}

/**
 * Which photo each item of a day shows: never the day's lead photo, and never one an earlier item of the same day
 * already shows (the row then shows its kind's icon). Keyed by item key.
 */
export function dayPhotos(items: readonly MItem[], day: Pick<PlannerDay, "plan">, hero?: string): Map<string, string | undefined> {
  const used = new Set(hero ? [hero] : []);
  return new Map(items.map((item) => {
    const src = itemPhoto(item, day);
    if (!src || used.has(src)) return [item.key, undefined];
    used.add(src);
    return [item.key, src];
  }));
}

/**
 * The small line under the place name on a day's lead photo: what the photo shows, from the same caption the
 * customer page uses for it ("Gangaur Ghat, Udaipur" → "Gangaur Ghat" under the big "Udaipur"). Without a caption,
 * the region's area ("Rajasthan"); the customer page then captions it with the place, which is the big name here.
 */
export function heroCaption(src: string | undefined, place: string, photos: readonly { src: string; label: string }[], area?: string): string | undefined {
  const label = src ? photos.find((photo) => photo.src === src)?.label?.trim() : undefined;
  const name = place.trim();
  if (!label || label.toLowerCase() === name.toLowerCase()) return area;
  const suffix = `, ${name}`;
  return name && label.toLowerCase().endsWith(suffix.toLowerCase()) ? label.slice(0, -suffix.length) : label;
}
