import {
  images,
  load,
  sample,
  total,
  uid,
  type Day,
  type Proposal,
} from "./model";
import type { CustomerPreviewLayout } from "./customer-preview-layouts";
import type { CustomerContact } from "./customer-contact";
import type { TravellerPhoto } from "./traveller-feedback";

export type ProposalKind = "Trip" | "Visa" | "Flight" | "Stay" | "Transfer";
export type EditMode = "Simple" | "Advanced";
export interface RouteStop {
  id: string;
  city: string;
  nights: number;
}
export interface ProposalRoute {
  startCity: string;
  endCity: string;
  finalDayCity?: string;
  stops: RouteStop[];
}
export const routeNights = (route: ProposalRoute) =>
  route.stops.reduce((total, stop) => total + stop.nights, 0);

export function validRoute(value: unknown, allowEndpointsOnly = false): value is ProposalRoute {
  if (!value || typeof value !== "object") return false;
  const route = value as ProposalRoute;
  return (
    typeof route.startCity === "string" &&
    route.startCity.length <= 160 &&
    typeof route.endCity === "string" &&
    route.endCity.length <= 160 &&
    (route.finalDayCity === undefined ||
      (typeof route.finalDayCity === "string" &&
        !!route.finalDayCity.trim() &&
        route.finalDayCity.length <= 160)) &&
    Array.isArray(route.stops) &&
    (route.stops.length > 0 || (allowEndpointsOnly && !!(route.startCity.trim() || route.endCity.trim()))) &&
    route.stops.length <= 20 &&
    new Set(route.stops.map((stop) => stop?.id)).size === route.stops.length &&
    route.stops.every(
      (stop) =>
        stop &&
        typeof stop.id === "string" &&
        !!stop.id &&
        typeof stop.city === "string" &&
        !!stop.city.trim() &&
        stop.city.length <= 160 &&
        Number.isInteger(stop.nights) &&
        stop.nights >= 0 &&
        stop.nights <= 59,
    ) &&
    routeNights(route) <= 59
  );
}

/**
 * V4 · H: one timed line of a day's plan, in the order the customer reads it. A line with `serviceId`
 * stands for that day's activity service (its time, title and description live on the service).
 */
export interface DayPlanItem {
  id: string;
  time: string;
  title: string;
  description: string;
  serviceId?: string;
  /** V4 · L: the photo of a place added from the library or by hand (staff copy; the customer reads `media`). */
  image?: string;
  /** V4 · L: a customer note from the Notes tab (a line without a time). */
  note?: boolean;
}
export interface PlannerDay extends Day {
  /** V4 · H: the day's plan lines. Optional and additive; earlier versions ignore it. */
  plan?: DayPlanItem[];
  image?: string;
  /** Day copy fields staff have changed, including fields they intentionally cleared. */
  locationCopyOverrides?: ("title" | "description" | "image")[];
  /** Extra customer-facing photos for the day, shown after the day's main photo. */
  gallery?: string[];
  media?: import("./customer/customer-data").DayMedia[];
  weatherOverride?: import("../weather/weather-normals").WeatherOverride;
  serviceOrder?: "chronological" | "manual";
}
export interface PlannerProposal extends Proposal {
  route?: ProposalRoute;
  pricing?: {
    taxPercent: number;
    tcsPercent?: number;
    tcsEffectiveFrom?: string;
    marginMode: "overall" | "service";
    marginPercent: number;
    serviceMargins: Record<string, number>;
  };
  requirements?: {
    customerType: "Individual" | "Company";
    email: string;
    phone: string;
    departureCity: string;
    destinationType: "Domestic" | "International";
    preferences: string;
  };
  kind?: ProposalKind;
  kinds?: ProposalKind[];
  editMode?: EditMode;
  children?: number;
  infants?: number;
  groups?: number;
  rooms?: number;
  quotedPrice?: number;
  customerQuote?: { itinerary: number; tax: number; total: number };
  coverHighlight?: string;
  destinationLine?: string;
  coverPhotos?: import("./customer/cover-content").CoverPhoto[];
  priceBreakdown?: import("./customer/price-breakdown").PriceBreakdown;
  customerLayout?: CustomerPreviewLayout;
  customerContact?: CustomerContact;
  brandKit?: import("../brand/brand-theme").BrandKit;
  pastGuests?: import("./customer/customer-data").PastGuestPhoto[];
  childAges?: number[];
  travellerPhotos?: TravellerPhoto[];
  queryId?: string;
  revision?: { name: string; note: string; at: string };
  decision?: {
    status: "Accepted" | "Declined";
    name: string;
    note: string;
    at: string;
  };
  days: PlannerDay[];
}
export interface TravelQuery {
  party?: { adults: number; childAges: number[]; rooms: number };
  id: string;
  client: string;
  initials: string;
  destination: string;
  start: string;
  nights: number;
  travelers: number;
  kind: ProposalKind;
  budget: number;
  note: string;
  received: string;
}
export const queries: TravelQuery[] = [
  {
    id: "Q-2048",
    client: "Aarav & Meera Shah",
    initials: "AS",
    destination: "Bali, Indonesia",
    start: "2027-02-14",
    nights: 4,
    travelers: 2,
    kind: "Trip",
    budget: 120000,
    note: "Anniversary escape. A quiet stay in Ubud, then a few days by the ocean. Private transfers preferred.",
    received: "Today, 10:42",
  },
  {
    id: "Q-2047",
    client: "Riya Kapoor",
    initials: "RK",
    destination: "Dubai, UAE",
    start: "2027-01-18",
    nights: 0,
    travelers: 1,
    kind: "Visa",
    budget: 8500,
    note: "Tourist visa for a short Dubai visit. Please include processing time and required documents.",
    received: "Today, 09:15",
  },
  {
    id: "Q-2046",
    client: "The Menon family",
    initials: "AM",
    destination: "Kyoto & Tokyo, Japan",
    start: "2027-03-20",
    nights: 7,
    travelers: 5,
    kind: "Trip",
    budget: 480000,
    note: "Family holiday with two children. Two rooms, a relaxed pace, and a mix of city and cultural experiences.",
    received: "Yesterday",
  },
  {
    id: "Q-2045",
    client: "Kabir Sethi",
    initials: "KS",
    destination: "Delhi → London",
    start: "2027-01-05",
    nights: 0,
    travelers: 1,
    kind: "Flight",
    budget: 65000,
    note: "One-way flight. Economy, one checked bag, and flexible departure time.",
    received: "Yesterday",
  },
];
export const dateAt = (start: string, offset: number) => {
  const date = new Date(`${start}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
export const dateLabel = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function quoteBreakdown(p: PlannerProposal) {
  const base = Math.round(
    Number.isFinite(p.quotedPrice) && p.quotedPrice! >= 0
      ? p.quotedPrice!
      : total(p),
  );
  const pricing = p.pricing;
  const bounded = (value: number) =>
    Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const margin = !pricing
    ? 0
    : pricing.marginMode === "service" && p.quotedPrice === undefined
      ? p.days
          .flatMap((d) => d.services)
          .filter((s) => !s.optional)
          .reduce(
            (sum, s) =>
              sum +
              (s.price * bounded(pricing.serviceMargins?.[s.id] || 0)) / 100,
            0,
          )
      : (base * bounded(pricing.marginPercent)) / 100;
  // All displayed rates are whole INR. Round each line before computing the
  // next, so the displayed subtotal, markup and tax reconcile with the total.
  const roundedMargin = Math.round(margin);
  const tax = Math.round(
    ((base + roundedMargin) * bounded(pricing?.taxPercent || 0)) / 100,
  );
  return {
    base,
    margin: roundedMargin,
    tax,
    total: base + roundedMargin + tax,
  };
}
export const amountFor = (p: PlannerProposal) =>
  p.pricing
    ? quoteBreakdown(p).total
    : Number.isFinite(p.quotedPrice) && p.quotedPrice! >= 0
      ? p.quotedPrice!
      : total(p);
export const modeFor = (p: PlannerProposal): EditMode =>
  p.editMode || "Advanced";
export const kindFor = (p: PlannerProposal): ProposalKind => p.kind || "Trip";
export const kindsFor = (p: PlannerProposal): ProposalKind[] =>
  p.kinds ?? [kindFor(p)];
export const proposalTypeLabel = (p: PlannerProposal) =>
  kindsFor(p).join(" + ");
export const imageFor = (day: PlannerDay) =>
  day.image || day.services.find((s) => s.image)?.image || "";
export const newDay = (location: string): PlannerDay => ({
  id: uid(),
  title: "",
  location,
  description: "",
  image: "",
  services: [],
});
export function loadPlanner(): PlannerProposal[] {
  return load().map((p: PlannerProposal) => ({
    ...p,
    days: p.days.map((day, i) => ({
      ...day,
      image:
        day.image ??
        (imageFor(day) || [images.cover, images.temple, images.coast][i % 3]),
    })),
  }));
}
export function blankProposal(query?: TravelQuery): PlannerProposal {
  const base = sample();
  return {
    ...base,
    id: uid(),
    title: query
      ? `${query.kind === "Trip" ? "Your" : query.kind} ${query.destination.split(",")[0]} ${query.kind === "Trip" ? "escape" : "proposal"}`
      : "",
    client: query?.client || "",
    destination: query?.destination || "",
    start: query?.start || "2027-02-14",
    travelers: query?.travelers || 2,
    kind: query?.kind || "Trip",
    queryId: query?.id,
    editMode: "Simple",
    children: 0,
    infants: 0,
    groups: 1,
    rooms: 1,
    cover: "",
    intro: "",
    inclusions: "",
    exclusions: "",
    quotedPrice: undefined,
    days: Array.from(
      { length: query?.kind === "Trip" ? query.nights + 1 : 1 },
      () => newDay(query?.destination.split(",")[0] || ""),
    ),
    status: "Draft",
    decision: undefined,
  };
}
