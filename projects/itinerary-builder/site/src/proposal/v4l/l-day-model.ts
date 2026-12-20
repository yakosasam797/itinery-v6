/**
 * V4 · L day model: what the builder's tabs and the side panel write onto a day. Everything maps onto the fields the
 * customer templates already read, so the customer view fills as staff work:
 *
 * - Place to go → a timed plan line (time, name, short description) and, when it has a photo, a day photo whose
 *   caption is the place's name (the template captions each photo with it).
 * - Activity / Meal / Transport / Flight → a service of that type with a plan line linked to it (activities and meals
 *   are read in the day plan; their photos join the day's photos under their own name).
 * - Notes → a customer note (a plan line without a time) and a staff note that never reaches the customer.
 * - Booked? on a stay → `lBookings`, staff only; Yes also records the hotel status as Confirmed.
 *
 * Pure functions; unit-tested in `v4l.test.ts`.
 */
import type { DayMedia } from "../customer/customer-data";
import { migratedDayMedia } from "../customer/customer-data";
import { newDay, type DayPlanItem, type PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { uid, type Service } from "../model";
import { planId } from "../v4h/day-plan";
import { setJHotelStatus } from "../v4j/hotel-status";
import { endPlace, type RouteStop } from "../v4j/j-model";
import type { LKind, LibraryItem } from "./library";
import type { LBooking } from "./l-proposal";

/** "flights" is kept for old links only: round 3 shows flights inside Transport. */
export type LTab = "itinerary" | "stay" | "flights" | "transport" | "activities" | "meals" | "notes";
/** Trip-wide parts kept from K (cover, price, terms) — not organised by day. */
export type LTripPart = "trip" | "price" | "terms";
export type LSection = LTab | LTripPart;

export const lTabs: { id: LTab; label: string; kind?: LKind }[] = [
  // Fix pass 3: "Day plan", so it never reads as the record's own Itinerary tab.
  { id: "itinerary", label: "Day plan", kind: "place" },
  { id: "stay", label: "Stay" },
  { id: "transport", label: "Transport", kind: "transport" },
  { id: "activities", label: "Activities", kind: "activity" },
  { id: "meals", label: "Meals", kind: "meal" },
  { id: "notes", label: "Notes" },
];
export const lTripParts: { id: LTripPart; label: string }[] = [
  { id: "trip", label: "Cover" },
  { id: "price", label: "Price" },
  { id: "terms", label: "Inclusions & terms" },
];
export const isLSection = (value: string | null): value is LSection =>
  !!value && (lTabs.some(({ id }) => id === value) || lTripParts.some(({ id }) => id === value));

/** The service type each kind is saved as (the types every earlier screen and the customer page already read). */
export const serviceTypeOf: Record<Exclude<LKind, "place">, string> = {
  activity: "Experience", meal: "Meal", transport: "Transfer", flight: "Flight",
};
export const tabOfService = (service: Pick<Service, "type">): LTab | undefined =>
  service.type === "Place" ? "itinerary"
  : service.type === "Stay" ? "stay"
  : service.type === "Flight" ? "transport"
  : service.type === "Transfer" || service.type === "Train" || service.type === "Ferry" ? "transport"
  : service.type === "Meal" ? "meals"
  : service.type === "Experience" || service.type === "Extra" ? "activities" : undefined;

/** What a day holds, for the left day list's counts. */
export function dayCounts(day: PlannerDay) {
  const of = (tab: LTab) => day.services.filter((service) => tabOfService(service) === tab).length;
  return {
    itinerary: placeLines(day).length + of("itinerary"),
    stay: of("stay"), flights: of("flights"), transport: of("transport"), activities: of("activities"), meals: of("meals"),
    notes: (day.plan ?? []).filter(({ note }) => note).length,
  };
}

/** Round 3: a day starts with no region; until one is picked it shows only its date, title and the Region field. */
export const hasRegion = (day: Pick<PlannerDay, "location">) => Boolean(day.location.trim());
/** Add day: a blank day (no city, no title, no weather) that the Region field fills. */
export const blankLDay = (): PlannerDay => ({ ...newDay(""), title: "" });

/** The day's places to go: plan lines that are neither a linked service nor a note. */
export const placeLines = (day: Pick<PlannerDay, "plan">) => (day.plan ?? []).filter(({ serviceId, note }) => !serviceId && !note);

/** The entry staff confirm in the side panel: from the library or typed by hand. Same fields either way. */
export interface LEntry {
  kind: LKind;
  time: string;
  name: string;
  subtext: string;
  image?: string;
  price?: number;
  vendor?: string;
  libraryId?: string;
  vehicleType?: string;
}

export const entryFromLibrary = (item: LibraryItem): LEntry => ({
  kind: item.kind, time: item.time ?? "", name: item.name, subtext: item.subtext, image: item.image,
  price: item.price, vendor: item.vendor, libraryId: item.id,
});

export type EntryErrors = Partial<Record<"time" | "name" | "subtext" | "image", string>>;

/** Manual add: a name is required; a time must be a clock time; a photo must be a web or site path. */
export function validateEntry(entry: Pick<LEntry, "time" | "name" | "subtext" | "image">): EntryErrors {
  const errors: EntryErrors = {};
  if (!entry.name.trim()) errors.name = "Enter the name customers will see.";
  else if (entry.name.trim().length > 80) errors.name = "Keep the name under 80 characters.";
  if (entry.time && !/^\d{2}:\d{2}$/.test(entry.time)) errors.time = "Enter a time like 09:30.";
  if (entry.subtext.trim().length > 160) errors.subtext = "Keep the short description to one line (160 characters).";
  if (entry.image && !/^(https?:\/\/\S+|\/\S+)$/.test(entry.image.trim())) errors.image = "Paste a photo link that starts with https:// or choose one from your media.";
  return errors;
}

/** Plan lines in time order; lines without a time keep their place after the timed ones before them. */
export function insertByTime(plan: DayPlanItem[], line: DayPlanItem, timeOf: (item: DayPlanItem) => string): DayPlanItem[] {
  if (!line.time) return [...plan, line];
  const at = plan.findIndex((item) => { const t = timeOf(item); return !!t && t > line.time; });
  return at < 0 ? [...plan, line] : [...plan.slice(0, at), line, ...plan.slice(at)];
}

/** A photo for the day's gallery, captioned with the place's name (customers see the name on the photo). */
export function withPhoto(day: PlannerDay, src: string | undefined, caption: string): PlannerDay {
  const image = src?.trim();
  if (!image) return day;
  const media = migratedDayMedia(day);
  if (media.some((item) => item.src === image) || day.image === image) return day;
  return { ...day, media: [...media, { kind: "photo", src: image, caption: caption.trim() } satisfies DayMedia] };
}

/** Add a place, activity, meal, transfer or flight to a day. Returns the day and the new line's id. */
export function addEntry(day: PlannerDay, entry: LEntry, { costablePlace = false } = {}): { day: PlannerDay; lineId: string; serviceId?: string } {
  const lineId = planId();
  const time = entry.time.trim();
  const timeOf = (item: DayPlanItem) => item.serviceId ? day.services.find(({ id }) => id === item.serviceId)?.time ?? "" : item.time;
  if (entry.kind === "place" && !costablePlace) {
    const line: DayPlanItem = { id: lineId, time, title: entry.name.trim(), description: entry.subtext.trim(), ...(entry.image?.trim() && { image: entry.image.trim() }) };
    return { day: withPhoto({ ...day, plan: insertByTime(day.plan ?? [], line, timeOf) }, entry.image, entry.name), lineId };
  }
  const price = entry.kind === "place" ? 0 : entry.price ?? 0;
  const service: Service = {
    id: uid(), type: entry.kind === "place" ? "Place" : serviceTypeOf[entry.kind], title: entry.name.trim(), description: entry.subtext.trim(), time,
    price, cost: price, ...(price ? {} : { pricePending: entry.kind !== "flight" }),
    image: entry.kind === "transport" || entry.kind === "flight" ? "" : entry.image?.trim() ?? "",
    ...(entry.kind === "transport" && entry.image && { photo: entry.image }),
    ...(entry.kind === "transport" && entry.vehicleType?.trim() && { vehicle: { type: entry.vehicleType.trim(), seats: 0, bags: 0 } }),
    layout: "text", internalNote: "", optional: false, ...(entry.vendor && { vendorName: entry.vendor }),
    ...(entry.libraryId && { inventoryItemId: entry.libraryId }),
  };
  const line: DayPlanItem = { id: lineId, time: "", title: "", description: "", serviceId: service.id };
  const next = { ...day, services: [...day.services, service] };
  return { day: { ...next, plan: insertByTime(next.plan ?? [], { ...line, time }, (item) => item.id === lineId ? time : timeOf(item)).map((item) => item.id === lineId ? line : item) }, lineId, serviceId: service.id };
}

/**
 * Add a flight to its day: the service, and a plan line linked to it in time order, so the customer day lists it
 * with the day's places ("08:05 Bengaluru → Jaipur · IndiGo 6E 2131").
 */
export function addFlightToDay(day: PlannerDay, service: Service): PlannerDay {
  const timeOf = (item: DayPlanItem) => item.serviceId ? (item.serviceId === service.id ? service.time : day.services.find(({ id }) => id === item.serviceId)?.time ?? "") : item.time;
  const line: DayPlanItem = { id: planId(), time: "", title: "", description: "", serviceId: service.id };
  const plan = insertByTime(day.plan ?? [], { ...line, time: service.time }, timeOf).map((item) => item.id === line.id ? line : item);
  return { ...day, services: [...day.services, service], plan };
}

/**
 * Transport in the order it happens: by time; a flight without a time comes before the day's transfers (it is
 * usually what the airport pickup meets).
 */
export function transportOrder(a: Pick<Service, "time" | "type">, b: Pick<Service, "time" | "type">): number {
  const key = (s: Pick<Service, "time" | "type">) => s.time || (s.type === "Flight" ? "00:00" : "99:99");
  return key(a).localeCompare(key(b)) || (a.type === "Flight" ? -1 : 0) - (b.type === "Flight" ? -1 : 0);
}

/** Edit a place line (time, name, short description). Its photo caption follows the name. */
export function editPlace(day: PlannerDay, lineId: string, patch: Partial<Pick<DayPlanItem, "time" | "title" | "description">>): PlannerDay {
  const line = day.plan?.find(({ id }) => id === lineId);
  if (!line) return day;
  const next = { ...line, ...patch };
  const media = line.image && patch.title !== undefined
    ? migratedDayMedia(day).map((item) => item.src === line.image ? { ...item, caption: patch.title!.trim() } : item) : undefined;
  return { ...day, plan: day.plan!.map((item) => item.id === lineId ? next : item), ...(media && { media }) };
}

/** Remove a place line and the photo it brought (unless another line uses the same photo). */
export function removePlace(day: PlannerDay, lineId: string): PlannerDay {
  const line = day.plan?.find(({ id }) => id === lineId);
  if (!line) return day;
  const plan = day.plan!.filter(({ id }) => id !== lineId);
  const stillUsed = line.image && plan.some(({ image }) => image === line.image);
  const media = line.image && !stillUsed ? migratedDayMedia(day).filter(({ src }) => src !== line.image) : undefined;
  return { ...day, plan, ...(media && { media }) };
}

export function moveLine(day: PlannerDay, lineId: string, by: -1 | 1): PlannerDay {
  const plan = [...(day.plan ?? [])];
  const from = plan.findIndex(({ id }) => id === lineId);
  const to = from + by;
  if (from < 0 || to < 0 || to >= plan.length) return day;
  const [line] = plan.splice(from, 1);
  plan.splice(to, 0, line);
  return { ...day, plan };
}

/** Remove a service (and its linked line) from a day. */
export function removeService(day: PlannerDay, serviceId: string): PlannerDay {
  return { ...day, services: day.services.filter(({ id }) => id !== serviceId), plan: day.plan?.filter((item) => item.serviceId !== serviceId) };
}

/** The customer note for a day (Notes tab): one line without a time, at the end of the day plan. */
export function setCustomerNote(day: PlannerDay, text: string): PlannerDay {
  const value = text.trim();
  const plan = (day.plan ?? []).filter(({ note }) => !note);
  return { ...day, plan: value ? [...plan, { id: day.plan?.find(({ note }) => note)?.id ?? planId(), time: "", title: value, description: "", note: true }] : plan };
}
export const customerNoteOf = (day: Pick<PlannerDay, "plan">) => day.plan?.find(({ note }) => note)?.title ?? "";

export function setStaffNote(p: OperationalProposal, dayId: string, text: string): OperationalProposal {
  const { [dayId]: _old, ...rest } = p.lStaffNotes ?? {};
  return { ...p, lStaffNotes: text.trim() ? { ...rest, [dayId]: text } : rest };
}

/** Add hotel → Booked? Yes records it as booked (hotel status Confirmed, with the confirmation number in the note). */
export function setBooking(p: OperationalProposal, serviceId: string, booking: LBooking, now = new Date().toISOString()): OperationalProposal {
  const clean: LBooking = { booked: booking.booked, ...(booking.booked && booking.confirmation?.trim() && { confirmation: booking.confirmation.trim() }) };
  const next = { ...p, lBookings: { ...p.lBookings, [serviceId]: clean } };
  if (!next.jHotels?.[serviceId]) return next;
  const was = next.jHotels[serviceId].status;
  if (clean.booked && was !== "confirmed")
    return setJHotelStatus(next, serviceId, "confirmed", { now, note: clean.confirmation ? `Booked by staff · confirmation ${clean.confirmation}` : "Booked by staff" });
  if (!clean.booked && was === "confirmed") return setJHotelStatus(next, serviceId, "not-asked", { now, note: "Marked as not booked" });
  return next;
}

/** The day a service belongs to. */
export const dayOfService = (p: Pick<OperationalProposal, "days">, serviceId: string) =>
  p.days.find(({ services }) => services.some(({ id }) => id === serviceId));

export function replaceDay(p: OperationalProposal, day: PlannerDay): OperationalProposal {
  return { ...p, days: p.days.map((d) => d.id === day.id ? day : d) };
}

/**
 * The route for the header (fix pass 3): only days with a region count. A night counts while a later day still has a
 * region, so a blank day added at the end ("Add day") adds nothing until its region is picked.
 */
export function lRouteStops(p: Pick<OperationalProposal, "days">): RouteStop[] {
  const lastPlaced = p.days.reduce((last, day, index) => endPlace(day.location) ? index : last, -1);
  const stops: RouteStop[] = [];
  p.days.forEach((day, index) => {
    const place = endPlace(day.location);
    if (!place) return;
    const night = index < lastPlaced ? 1 : 0;
    const last = stops.at(-1);
    if (last?.place === place) last.nights += night;
    else stops.push({ place, nights: night, dayIndex: index });
  });
  return stops;
}
