/**
 * V4 · M detail view (designer feedback 2026-11-28: “if user clicking the hotel already added he want see in the
 * drawer... not for edit just see that stay or places whatever in a detailed view... only give icon for edit”).
 * Which row a click opens, and what the read-only view shows for it. Pure; unit-tested in `v4m.test.ts`.
 */
import { findItineraryStay } from "../v4q/catalogue";
import { dateAt } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { dayDateLabel, stayDetails } from "../v4-itinerary";
import type { LBooking } from "../v4l/l-proposal";
import { stayPhoto } from "../v4l/l-stay-card";
import { type LStay } from "../v4l/stays";
import type { EditTarget } from "./m-edit-model";
import { flightChoiceOf } from "./m-edit-model";
import { flightPhoto, type MKind } from "./m-timeline-model";

/** The kinds a row click opens in the detail view (notes edit in place). */
export const viewable = (kind: MKind): boolean => kind !== "note" && kind !== "team-note";

/** Clicks on a row's own controls (rename, time, ⋯, tags, links) never open the detail view. */
export const rowControlSelector = "button, a, input, textarea, select, [role='menu'], [role='menuitem'], .mt-more, .mt-staff, .pt-tag";

export interface DetailRequest { kind: MKind; target: EditTarget; dayId: string; photo?: string }

export interface DetailFact { label: string; value: string }

export interface Detail {
  kind: MKind;
  title: string;
  /** "Day 2 · Sun 7 Feb · Jaipur" */
  dayLine: string;
  photo?: string;
  description?: string;
  facts: DetailFact[];
  /** Staff-only booking status (stays and flights). */
  booking?: LBooking;
  /** Stays: the hotel, its check-in day and nights, for the Requirement and Contact hotel. */
  stay?: { stay: LStay; dayId: string; nights: number; roomTypeName?: string; mealPlan?: string; serviceId: string };
}


/** The listed hotel a stay service is, or one made from the service (a hotel added by hand). */
export function lStayFor(service: Pick<Service, "id" | "title" | "image" | "photo">, city: string): LStay {
  return findItineraryStay(service.title)
    ?? { key: `ls:edit:${service.id}`, name: service.title, area: "", city, stars: 4, rating: 0, reviews: 0, image: service.image || service.photo || undefined, kind: "hotel", custom: true };
}

/** The stay's check-in day (where its service sits) and nights. */
function stayRun(p: OperationalProposal, serviceId: string): { checkIn: number; nights: number } | undefined {
  const checkIn = p.days.findIndex(({ services }) => services.some(({ id }) => id === serviceId));
  if (checkIn < 0) return undefined;
  const service = p.days[checkIn].services.find(({ id }) => id === serviceId)!;
  return { checkIn, nights: Math.max(1, stayDetails(p, service).nights) };
}

export function detailOf(p: OperationalProposal, request: DetailRequest): Detail | undefined {
  if (!viewable(request.kind)) return undefined;
  const index = p.days.findIndex(({ id }) => id === request.dayId);
  const day = p.days[index];
  if (!day) return undefined;
  const dayLabel = (n: number) => [`Day ${n + 1}`, dateAt(p.start, n) ? dayDateLabel(dateAt(p.start, n)!, " ") : "", p.days[n]?.location.trim() ?? ""].filter(Boolean).join(" · ");
  const where = [day.location.trim(), p.destination?.trim()].filter(Boolean).join(", ");

  if (request.kind === "place" && !request.target.serviceId) {
    const line = day.plan?.find(({ id }) => id === request.target.lineId);
    if (!line) return undefined;
    return {
      kind: "place", title: line.title || "Place", dayLine: dayLabel(index), photo: request.photo || line.image || undefined,
      description: line.description || undefined,
      facts: [{ label: "Time", value: line.time || "Any time" }, ...(where ? [{ label: "Location", value: where }] : [])],
    };
  }

  const service = p.days.flatMap(({ services }) => services).find(({ id }) => id === request.target.serviceId);
  if (!service) return undefined;
  const booking = p.lBookings?.[service.id];

  if (request.kind === "stay") {
    const run = stayRun(p, service.id) ?? { checkIn: index, nights: 1 };
    const room = service.customerStay?.roomType;
    const meal = service.customerStay?.mealPlan;
    const note = p.jHotels?.[service.id]?.note;
    return {
      kind: "stay", title: service.title, dayLine: dayLabel(run.checkIn), photo: request.photo || stayPhoto(service), booking: booking ?? { booked: false },
      facts: [
        ...(note ? [{ label: "Note", value: note }] : []),
      ],
      stay: { stay: lStayFor(service, p.days[run.checkIn]?.location ?? day.location), dayId: p.days[run.checkIn]?.id ?? day.id, nights: run.nights, roomTypeName: room, mealPlan: meal, serviceId: service.id },
    };
  }

  if (request.kind === "flight") {
    const flight = flightChoiceOf(service, day.id, booking);
    return {
      kind: "flight", title: service.title, dayLine: dayLabel(index), photo: request.photo || service.image || service.photo || flightPhoto, booking: booking ?? { booked: false },
      facts: [
        { label: "From", value: flight.from || "—" }, { label: "To", value: flight.to || "—" },
        ...(flight.departs ? [{ label: "Departs", value: flight.departs }] : []),
        ...(flight.arrives ? [{ label: "Lands", value: flight.arrives }] : []),
        ...(flight.flight ? [{ label: "Flight", value: flight.flight }] : []),
      ],
    };
  }

  return {
    kind: request.kind, title: service.title, dayLine: dayLabel(index), photo: request.photo || service.image || service.photo || undefined,
    description: service.description || undefined,
    facts: [
      { label: "Time", value: service.time || "Any time" },
      ...(service.vendorName ? [{ label: "Supplier", value: service.vendorName }] : []),
      ...(where ? [{ label: "Location", value: where }] : []),
    ],
  };
}
