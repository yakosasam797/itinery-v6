// V4 · J builder model: pure helpers that read the proposal the way the customer page does, so each builder
// section (Trip, Days, Stays, Transport, Activities, Price & payments, Inclusions & terms) edits exactly what
// that part of the template shows and can say what is still missing.
import type { PlannerDay } from "../direction-model";
import { details, rateState } from "../l-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { routeFor } from "../proposal-route-model";
import { stayDetails } from "../v4-itinerary";
import { dayPhotos, isPlanService } from "../v4h/day-plan";

export type JSection = "trip" | "days" | "stays" | "transport" | "activities" | "price" | "terms";

/** Builder sections in the customer page's own order. `target` is the customer page element each one edits. */
export const jSections: { id: JSection; label: string; target: string }[] = [
  { id: "trip", label: "Trip", target: ".cx-cover" },
  { id: "days", label: "Days", target: "#itinerary" },
  { id: "stays", label: "Stays", target: "#stays" },
  { id: "transport", label: "Transport", target: "#transport" },
  { id: "activities", label: "Activities", target: "#itinerary" },
  { id: "price", label: "Price & payments", target: "#trip-price" },
  { id: "terms", label: "Inclusions & terms", target: ".cx-terms" },
];

export const isJSection = (value: unknown): value is JSection => jSections.some(({ id }) => id === value);

const transportTypes = new Set(["Transfer", "Flight", "Train", "Ferry"]);
export const isTransport = ({ type }: Pick<Service, "type">) => transportTypes.has(type);
export const isActivity = ({ type }: Pick<Service, "type">) => type === "Experience";

/** Where a day ends: the last place of "Gangtok → Pelling". */
export const endPlace = (location: string) => location.split("→").at(-1)?.trim() ?? location.trim();

export interface NightStay {
  service: Service;
  /** Index of the day the stay starts (check-in day). */
  checkIn: number;
  /** 1-based night within this stay. */
  night: number;
  nights: number;
}

/**
 * Every stay covering each night of one option's view (index = night − 1 = the day the night follows).
 * Split hotels on one night (V4 · E) appear side by side.
 */
export function staysByNight(view: OperationalProposal): NightStay[][] {
  const nights = Math.max(0, view.days.length - 1);
  const result = Array.from({ length: nights }, () => [] as NightStay[]);
  view.days.forEach((day, checkIn) => {
    for (const service of day.services) {
      if (service.type !== "Stay" || service.optional) continue;
      const { nights: count } = stayDetails(view, service);
      for (let night = 1; night <= count && checkIn + night - 1 < nights; night++)
        result[checkIn + night - 1].push({ service, checkIn, night, nights: count });
    }
  });
  return result;
}

/** Whether this proposal books hotels at all (requirements can switch hotels off). */
export const booksHotels = (p: OperationalProposal) => details(p).coverage?.hotels !== false;
export const booksTransfers = (p: OperationalProposal) => details(p).coverage?.transfers !== false;

/** Night numbers (1-based) with no stay in this option. */
export function nightsWithoutStay(p: OperationalProposal, view: OperationalProposal): number[] {
  if (!booksHotels(p)) return [];
  return staysByNight(view).flatMap((stays, index) => stays.length ? [] : [index + 1]);
}

/** "Night 3" / "Nights 1–2". */
export const nightsLabel = (from: number, to: number) => from === to ? `Night ${from}` : `Nights ${from}–${to}`;

/** Groups night numbers into ranges: [1, 2, 4] → [{1–2}, {4–4}]. */
export function ranges(numbers: number[]) {
  const result: { from: number; to: number }[] = [];
  for (const value of [...numbers].sort((a, b) => a - b)) {
    const last = result.at(-1);
    if (last && value === last.to + 1) last.to = value;
    else result.push({ from: value, to: value });
  }
  return result;
}

export interface PlaceNights {
  id: string;
  place: string;
  /** Night numbers, inclusive. A night belongs to the place of the day it follows. */
  from: number;
  to: number;
  /** Index of the first day of the group. */
  dayIndex: number;
}

/** Consecutive nights in the same place: "Gangtok · Nights 1–2", "Pelling · Night 3". */
export function nightGroups(p: Pick<OperationalProposal, "days">): PlaceNights[] {
  const groups: PlaceNights[] = [];
  p.days.slice(0, -1).forEach((day, index) => {
    const place = endPlace(day.location) || "Place not set";
    const last = groups.at(-1);
    if (last && last.place === place && last.to === index) last.to = index + 1;
    else groups.push({ id: day.id, place, from: index + 1, to: index + 1, dayIndex: index });
  });
  return groups;
}

export interface TransportLeg {
  id: string;
  /** Index of the day the leg happens on. */
  dayIndex: number;
  from: string;
  to: string;
  kind: "arrive" | "move" | "depart";
}

/** The trip's moves: arriving from the start city, each change of place, and leaving for the end city. */
export function transportLegs(p: OperationalProposal): TransportLeg[] {
  if (!p.days.length) return [];
  const legs: TransportLeg[] = [];
  const route = routeFor(p);
  const first = endPlace(p.days[0].location);
  const start = route.startCity?.trim();
  const firstFrom = p.days[0].location.includes("→") ? p.days[0].location.split("→")[0].trim() : start;
  if (firstFrom && first && firstFrom !== first) legs.push({ id: `leg-${p.days[0].id}`, dayIndex: 0, from: firstFrom, to: first, kind: "arrive" });
  for (let index = 1; index < p.days.length; index++) {
    const from = endPlace(p.days[index - 1].location);
    const to = endPlace(p.days[index].location);
    if (from && to && from !== to) legs.push({ id: `leg-${p.days[index].id}`, dayIndex: index, from, to, kind: "move" });
  }
  const last = p.days.length - 1;
  const end = route.endCity?.trim();
  const lastPlace = endPlace(p.days[last].location);
  if (end && lastPlace && end !== lastPlace && !legs.some(({ dayIndex }) => dayIndex === last))
    legs.push({ id: `leg-end-${p.days[last].id}`, dayIndex: last, from: lastPlace, to: end, kind: "depart" });
  return legs;
}

/** Transport booked on a day in one option's view. */
export const transportOn = (view: OperationalProposal, dayIndex: number) =>
  view.days[dayIndex]?.services.filter((service) => isTransport(service) && !service.optional) ?? [];

/** Legs with nothing booked to get there, in this option. */
export function legsWithoutTransport(p: OperationalProposal, view: OperationalProposal) {
  if (!booksTransfers(p)) return [];
  return transportLegs(p).filter(({ dayIndex }) => !transportOn(view, dayIndex).length);
}

/** A day the customer can read: an intro, plan lines, an old free-text description or an activity. */
export function dayWritten(day: PlannerDay) {
  return Boolean(day.description?.trim() || day.plan?.some(({ title, description, serviceId }) => serviceId || title.trim() || description.trim())
    || day.services.some(isPlanService));
}

export type Mark = "done" | "missing" | "none";
export interface DayMarks { stay: Mark; transport: Mark; plan: Mark }

/** The days rail's three marks per day: tonight's stay, the day's transport, and what the customer reads. */
export function dayMarks(p: OperationalProposal, view: OperationalProposal): DayMarks[] {
  const nights = staysByNight(view);
  const legDays = new Set(transportLegs(p).map(({ dayIndex }) => dayIndex));
  const hotels = booksHotels(p);
  const transfers = booksTransfers(p);
  return p.days.map((day, index) => {
    const lastDay = index === p.days.length - 1;
    const stay: Mark = lastDay || !hotels ? (nights[index]?.length ? "done" : "none") : nights[index]?.length ? "done" : "missing";
    const booked = transportOn(view, index).length > 0;
    const transport: Mark = booked ? "done" : legDays.has(index) && transfers ? "missing" : "none";
    return { stay, transport, plan: dayWritten(view.days[index] ?? day) ? "done" : "missing" };
  });
}

/** What a day still needs before a customer reads it. */
export function dayGaps(day: PlannerDay): string[] {
  return [!day.location.trim() && "a place", !day.title.trim() && "a title", !dayWritten(day) && "an intro or plan"]
    .filter((gap): gap is string => Boolean(gap));
}

export interface SectionIssue {
  count: number;
  /** "2 nights without a stay". */
  label: string;
  /** The text shown on the tab after its name: "2 missing". */
  short: string;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Why the selected option has no price yet, or undefined once it is priced. `priced` is whether the customer price
 * is ready. Order: services without a rate (a hotel on request names itself), then nights without a stay, then an
 * empty option. `hint` is the staff line under the option's price.
 */
export function priceGap(p: OperationalProposal, view: OperationalProposal, priced: boolean):
  { count: number; label: string; short: string; hint: string } | undefined {
  const services = view.days.flatMap(({ services }) => services).filter((service) => !service.optional);
  const unpriced = services.filter((service) => rateState(p, service) === "Unpriced");
  if (unpriced.length) {
    const waiting = unpriced.filter(({ id }) => p.jHotels?.[id]?.source === "on-request");
    const hint = waiting.length === unpriced.length
      ? waiting.length === 1 ? `${waiting[0].title} is waiting for the hotel's price` : `${waiting.length} hotels are waiting for their price`
      : `${plural(unpriced.length, "service needs", "services need")} a rate`;
    return { count: unpriced.length, label: hint, short: `${unpriced.length} unpriced`, hint };
  }
  if (!services.length) return { count: 1, label: "Add services to price this option", short: "not priced", hint: "Add services to price it" };
  if (priced) return undefined;
  const nights = nightsWithoutStay(p, view).length;
  const hint = nights ? `Priced once every night has a stay · ${plural(nights, "night", "nights")} open`
    : "Not priced yet · open Costing to see what's missing";
  return { count: 1, label: hint, short: "not priced", hint };
}

/** What each builder section still misses, shown as text on the section tabs ("Stays · 2 missing"). Undefined = nothing missing. */
export function sectionIssues(p: OperationalProposal, view: OperationalProposal, cover: { title: string; intro: string }, priced = false):
  Partial<Record<JSection, SectionIssue>> {
  const issues: Partial<Record<JSection, SectionIssue>> = {};
  const trip = [!cover.title.trim() && "a cover title", !cover.intro.trim() && "an intro"].filter(Boolean);
  if (trip.length) issues.trip = { count: trip.length, label: `Add ${trip.join(" and ")}`, short: `${trip.length} to add` };
  const days = p.days.filter((day) => dayGaps(day).length).length;
  if (days) issues.days = { count: days, label: `${plural(days, "day needs", "days need")} a place, title or plan`, short: `${days} to finish` };
  const nights = nightsWithoutStay(p, view).length;
  if (nights) issues.stays = { count: nights, label: `${plural(nights, "night", "nights")} without a stay`, short: `${nights} missing` };
  const legs = legsWithoutTransport(p, view).length;
  if (legs) issues.transport = { count: legs, label: `${plural(legs, "move", "moves")} without transport`, short: `${legs} missing` };
  const price = priceGap(p, view, priced);
  if (price) issues.price = { count: price.count, label: price.label, short: price.short };
  const terms = [!p.inclusions?.trim() && "what's included", !p.terms?.trim() && "cancellation terms"].filter(Boolean);
  if (terms.length) issues.terms = { count: terms.length, label: `Add ${terms.join(" and ")}`, short: `${terms.length} to add` };
  return issues;
}

/** "10 travellers · 2 families · 4 rooms". */
export function partyLine(p: OperationalProposal, families: number) {
  const rooms = p.rooms ?? (details(p).rooms.length || 0);
  return [plural(p.travelers, "traveller", "travellers"), families > 1 && plural(families, "family", "families"),
    rooms > 0 && plural(rooms, "room", "rooms")].filter(Boolean).join(" · ");
}

export interface RouteStop { place: string; nights: number; dayIndex: number }

/** The route as the customer page reads it: places in order with their nights. */
export function routeStops(p: Pick<OperationalProposal, "days">): RouteStop[] {
  const stops: RouteStop[] = [];
  p.days.forEach((day, index) => {
    const place = endPlace(day.location);
    if (!place) return;
    const last = stops.at(-1);
    const night = index < p.days.length - 1 ? 1 : 0;
    if (last?.place === place) last.nights += night;
    else stops.push({ place, nights: night, dayIndex: index });
  });
  return stops;
}

/** Photos the customer sees for a day, main first (the day editor's gallery). */
export const photosOf = dayPhotos;

/**
 * A day being edited, laid over the stored day. The editor owns the day's words, photos and plan services
 * (activities); stays, transport and anything added elsewhere since the editor opened always come from the store.
 */
export function applyDraft(stored: PlannerDay, edited: PlannerDay, known: ReadonlySet<string>): PlannerDay {
  const fromStore = stored.services.filter((service) => !isPlanService(service) || !known.has(service.id));
  const fromDraft = edited.services.filter((service) => isPlanService(service) && !fromStore.some(({ id }) => id === service.id));
  return {
    ...edited,
    location: edited.location.trim() ? edited.location : stored.location,
    services: [...fromStore, ...fromDraft],
  };
}
