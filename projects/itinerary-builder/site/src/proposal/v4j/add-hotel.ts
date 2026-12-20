/**
 * V4 · J "Add hotel": price a picked hotel for the day's rooms and save it as the itinerary's Stay. A rate-card
 * hotel goes through G's resolver and `addGStay` (so Costing, the customer page, the PDF and G's stay page read it
 * as before); a hotel with no rate card is saved as "Price on request" with the total the hotel quoted, if any.
 * Every added stay starts "Not asked". Customer pages read only `Service.customerStay`.
 */
import { resolveOffer, type CandidateOffer, type MealPlanCode, type RoomTypeChoice } from "../v4g";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { requirementFromProposal, stayDates, toStayRequirement, type StayRequirementDraft } from "../v4g-ui/requirement";
import { addGStay } from "../v4g-ui/stay-actions";
import { mealPlanNames } from "../v4g";
import type { JHotel } from "./hotel-directory";
import { today, type JHotelRecord } from "./hotel-status";
import { isVariantK } from "../variant";
import { bedsForCard } from "../v4k/travellers-model";

export interface HotelPick {
  hotel: JHotel;
  dayId: string;
  nights: number;
  /** A rate-card room type id, applied to every room the type fits. */
  roomTypeId?: string;
  /** Free text when there's no rate card (or the room type's name). */
  roomTypeName: string;
  mealPlan: MealPlanCode;
  /** Empty = all options. */
  optionIds: string[];
  /** Price on request: the hotel's quoted total for the stay. */
  quotedTotal?: number | null;
  /** Save a rate-card hotel as "Price on request" (the card can't price these rooms, or staff have a quote). */
  onRequest?: boolean;
  note?: string;
  /** Replace this stay (keeps its option membership). */
  replaceId?: string;
}

/** The rooms to price: the day's saved requirement, else the proposal's families and rooms. */
export function roomsDraft(p: OperationalProposal, pick: Pick<HotelPick, "hotel" | "dayId" | "nights" | "mealPlan">): StayRequirementDraft {
  const draft = isVariantK() ? kRequirement(p, pick.dayId) : requirementFromProposal(p, pick.dayId);
  // V4 · K: the form records no beds; each child's bed follows what this hotel's rate card prints for their age.
  const rooms = isVariantK() && pick.hotel.card ? bedsForCard(draft.rooms, pick.hotel.card) : draft.rooms;
  return { ...draft, rooms, destination: pick.hotel.city, dayId: pick.dayId, nights: pick.nights, mealPlan: pick.mealPlan };
}

/**
 * V4 · K: the rooms always come from the party (Edit travellers and rooms is where rooms change in K), so a day's
 * older saved requirement never hides an edit. Its family requests and "same hotel" carry over.
 */
function kRequirement(p: OperationalProposal, dayId: string): StayRequirementDraft {
  const saved = requirementFromProposal(p, dayId);
  const party = requirementFromProposal({ ...p, stayRequirements: undefined }, dayId);
  const requests = new Map(saved.families.map(({ id, requests }) => [id, requests]));
  // K's default beds: the first two adults in a room take its beds, a third adult or more an extra bed.
  const rooms = party.rooms.map((room) => {
    let adults = 0;
    return { ...room, occupants: room.occupants.map((o) => o.category === "adult" && adults++ >= 2 && o.bed === "own" ? { ...o, bed: "extra-bed" as const } : o) };
  });
  return { ...party, rooms, sameHotel: saved.sameHotel, families: party.families.map((family) => ({ ...family, requests: requests.get(family.id) ?? family.requests })) };
}

/** "4 rooms · 2 families" */
export function roomsLine(draft: Pick<StayRequirementDraft, "rooms">): string {
  const families = new Set(draft.rooms.map(({ familyId }) => familyId)).size;
  const n = draft.rooms.length;
  return [`${n} ${n === 1 ? "room" : "rooms"}`, families > 1 && `${families} families`].filter(Boolean).join(" · ");
}

/** Whether the stay is priced from the hotel's quote rather than its rate card. */
export const pricedOnRequest = (pick: Pick<HotelPick, "hotel" | "onRequest">) => !pick.hotel.card || Boolean(pick.onRequest);

/** The G resolver's offer for a rate-card hotel, with the picked room type for every room. */
export function quoteHotel(p: OperationalProposal, pick: HotelPick): CandidateOffer | undefined {
  const card = pick.hotel.card;
  if (!card || pick.onRequest) return undefined;
  const draft = roomsDraft(p, pick);
  const choice: RoomTypeChoice = pick.roomTypeId ? Object.fromEntries(draft.rooms.map(({ id }) => [id, pick.roomTypeId!])) : {};
  return resolveOffer(toStayRequirement(p, draft), card, choice);
}

/** Room type names the offer actually uses (a room the picked type doesn't fit falls back to one that does). */
export function offerRoomTypes(offer: CandidateOffer): string[] {
  return [...new Set(offer.roomAssignments.flatMap(({ resolution }) => resolution ? [resolution.roomTypeName] : []))];
}

const customerMeal = (code: MealPlanCode) => mealPlanNames[code].replace(/ \(.*\)$/, "");

function withMembership(service: Service, optionIds: string[], previous?: Service): Service {
  const { tierIds: _ids, tierGroup: _group, ...rest } = service;
  if (previous) return { ...rest, ...(previous.tierIds && { tierIds: previous.tierIds }), ...(previous.tierGroup && { tierGroup: previous.tierGroup }) };
  return optionIds.length ? { ...rest, tierIds: [...optionIds] } : rest;
}

export function addJHotel(p: OperationalProposal, pick: HotelPick, now = new Date().toISOString()): { proposal: OperationalProposal; serviceId: string } {
  const draft = roomsDraft(p, pick);
  const previous = pick.replaceId ? p.days.flatMap(({ services }) => services).find(({ id }) => id === pick.replaceId) : undefined;
  let proposal: OperationalProposal;
  let serviceId: string;
  // The rate-card total the modal showed is the stay's sell and cost (Costing, Price and the PDF read it from here).
  let total = 0;
  const onRequest = pricedOnRequest(pick);
  if (pick.hotel.card && !onRequest) {
    const offer = quoteHotel(p, pick)!;
    total = offer.total ?? 0;
    ({ proposal, serviceId } = addGStay(p, draft, offer, pick.hotel.card.revision, { replaceId: pick.replaceId, now }));
  } else {
    ({ proposal, serviceId } = addOnRequestStay(p, draft, pick));
  }
  const record: JHotelRecord = {
    serviceId,
    hotelKey: pick.hotel.key,
    hotelName: pick.hotel.name,
    source: onRequest ? "on-request" : "rate-card",
    ...(onRequest && pick.quotedTotal && pick.quotedTotal > 0 && { quotedTotal: pick.quotedTotal }),
    ...(pick.note?.trim() && { note: pick.note.trim() }),
    status: "not-asked",
    history: [{ status: "not-asked", on: today(new Date(now)), at: now, note: `Added ${pick.hotel.name}` }],
  };
  const { [serviceId]: _old, ...otherJ } = proposal.jHotels ?? {};
  const { gStays } = proposal;
  return {
    serviceId,
    proposal: {
      ...proposal,
      days: proposal.days.map((day) => ({
        ...day,
        services: day.services.map((service) => service.id === serviceId
          ? withMembership(total > 0 ? { ...service, price: total, cost: total } : service, pick.optionIds, previous) : service),
      })),
      // A rate-card stay replaced by an on-request one must not keep the old resolved total.
      ...(onRequest && gStays?.[serviceId] && { gStays: Object.fromEntries(Object.entries(gStays).filter(([id]) => id !== serviceId)) }),
      jHotels: { ...otherJ, [serviceId]: record },
    },
  };
}

/** A hotel priced on request: the same Stay shape and allocation as G, priced by the hotel's quote. */
function addOnRequestStay(p: OperationalProposal, draft: StayRequirementDraft, pick: HotelPick): { proposal: OperationalProposal; serviceId: string } {
  const { index, checkIn, checkOut } = stayDates(p, draft);
  const serviceId = pick.replaceId ?? `j-stay-${draft.dayId}-${Date.now().toString(36)}`;
  // Customers see only a room type staff entered; an unknown one is left out, never a placeholder.
  const roomType = pick.roomTypeName.trim();
  const service: Service = {
    id: serviceId,
    type: "Stay",
    title: pick.hotel.name,
    description: roomType ? `${roomType} in ${pick.hotel.city}.` : `Stay in ${pick.hotel.city}.`,
    vendorId: pick.hotel.vendorId ?? "",
    vendorName: pick.hotel.vendorName ?? "",
    time: "14:00",
    price: 0,
    cost: 0,
    image: "",
    layout: "text",
    internalNote: "",
    optional: false,
    customerStay: { checkIn, checkOut, rooms: draft.rooms.length, roomType, mealPlan: customerMeal(pick.mealPlan) },
  };
  const travellerIds = draft.rooms.flatMap(({ occupants }) => occupants.flatMap(({ travellerId }) => travellerId ? [travellerId] : []));
  const l = p.l;
  return {
    serviceId,
    proposal: {
      ...p,
      stayRequirements: [...(p.stayRequirements ?? []).filter(({ dayId }) => dayId !== draft.dayId), structuredClone(draft)],
      days: p.days.map((day, i) => {
        const services = day.services.filter(({ id }) => id !== pick.replaceId);
        return i === index ? { ...day, services: [...services, service] } : { ...day, services };
      }),
      ...(l && { l: { ...l, selections: { ...l.selections, [serviceId]: {
        tierId: "", startDay: index + 1, endDay: index + 1 + draft.nights,
        participantIds: travellerIds.length ? travellerIds : l.travellers.map(({ id }) => id),
        vehicles: 1, bags: 0, handBags: 0,
      } } } }),
    },
  };
}

/** Days the stay can start on (every day but the last) and the most nights from a day. */
export function maxNightsFrom(p: Pick<OperationalProposal, "days">, dayId: string): number {
  const index = p.days.findIndex(({ id }) => id === dayId);
  return Math.max(1, p.days.length - 1 - Math.max(0, index));
}
