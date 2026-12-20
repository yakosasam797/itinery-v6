/**
 * V4 · G: turn a selected offer into the itinerary's Stay, and record the hotel's replies. Pure functions on the
 * proposal; the studio saves the result. Customer pages read only `customerStay` (hotel name, dates, rooms,
 * room types, meal plan): never the cost, the supplier or the notes kept in `gStays`.
 */
import { mealPlanNames, type CandidateOffer, type HotelAlternative, type MealPlanCode } from "../v4g";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { stayDates, type StayRequirementDraft } from "./requirement";
import { initialStatus, type GStayRecord, type HotelStatus } from "./stay-record";

export function saveRequirement(p: OperationalProposal, draft: StayRequirementDraft): OperationalProposal {
  const others = (p.stayRequirements ?? []).filter(({ dayId }) => dayId !== draft.dayId);
  return { ...p, stayRequirements: [...others, structuredClone(draft)] };
}

const customerMealPlan = (code: string) => code in mealPlanNames ? mealPlanNames[code as MealPlanCode].replace(/ \(.*\)$/, "") : code;

/** Adds the hotel as the Stay on the check-in day (or replaces `replaceId`), carrying the full allocation. */
export function addGStay(p: OperationalProposal, draft: StayRequirementDraft, offer: CandidateOffer, cardRevision: number,
  { replaceId, now = new Date().toISOString() }: { replaceId?: string; now?: string } = {}): { proposal: OperationalProposal; serviceId: string } {
  const { index, checkIn, checkOut } = stayDates(p, draft);
  const serviceId = replaceId ?? `g-stay-${draft.dayId}-${offer.hotel.cardId}-${Date.now().toString(36)}`;
  const roomTypes = [...new Set(offer.roomAssignments.flatMap(({ resolution }) => resolution ? [resolution.roomTypeName] : []))];
  const service: Service = {
    id: serviceId,
    type: "Stay",
    title: offer.hotel.name,
    description: `${roomTypes.join(", ")} in ${offer.hotel.city}.`,
    vendorId: offer.hotel.vendorId,
    vendorName: offer.hotel.vendorName,
    time: "14:00",
    price: 0,
    cost: 0,
    image: "",
    layout: "text",
    internalNote: "",
    optional: false,
    customerStay: {
      checkIn, checkOut, rooms: draft.rooms.length,
      roomType: roomTypes.join(", "),
      mealPlan: customerMealPlan(offer.mealPlan),
    },
  };
  const travellerIds = draft.rooms.flatMap(({ occupants }) => occupants.flatMap(({ travellerId }) => travellerId ? [travellerId] : []));
  const status = initialStatus(offer);
  const previous = replaceId ? p.gStays?.[replaceId] : undefined;
  const record: GStayRecord = {
    serviceId, requirement: structuredClone(draft), offer: structuredClone(offer), cardRevision, checkIn, checkOut,
    selectedAt: now, status, statusAt: now,
    history: [...(previous?.history ?? []), { status, at: now, note: `Selected ${offer.hotel.name}` }],
  };
  const l = p.l;
  const days = p.days.map((day, i) => {
    const services = day.services.filter(({ id }) => id !== replaceId);
    return i === index ? { ...day, services: [...services, service] } : { ...day, services };
  });
  return {
    serviceId,
    proposal: {
      ...saveRequirement(p, draft),
      days,
      gStays: { ...p.gStays, [serviceId]: record },
      ...(l && { l: { ...l, selections: { ...l.selections, [serviceId]: {
        tierId: "", startDay: index + 1, endDay: index + 1 + draft.nights,
        participantIds: travellerIds.length ? travellerIds : l.travellers.map(({ id }) => id),
        vehicles: 1, bags: 0, handBags: 0,
      } } } }),
    },
  };
}

export function setGStayStatus(p: OperationalProposal, serviceId: string, status: HotelStatus, note = "", now = new Date().toISOString()): OperationalProposal {
  const record = p.gStays?.[serviceId];
  if (!record) return p;
  return { ...p, gStays: { ...p.gStays, [serviceId]: {
    ...record, status, statusAt: now, statusNote: note || undefined,
    history: [...record.history, { status, at: now, ...(note && { note }) }],
  } } };
}

/** Records the hotel's alternative beside the requirement (never merged into it) and marks the stay "Alternative offered". */
export function setGStayAlternative(p: OperationalProposal, serviceId: string, alternative: HotelAlternative | undefined,
  now = new Date().toISOString()): OperationalProposal {
  const record = p.gStays?.[serviceId];
  if (!record) return p;
  const next = alternative ? { ...alternative, proposedAt: alternative.proposedAt ?? now } : undefined;
  const status: HotelStatus = next ? "alternative" : record.status === "alternative" ? "awaiting" : record.status;
  return { ...p, gStays: { ...p.gStays, [serviceId]: {
    ...record, alternative: next, status, statusAt: now,
    history: [...record.history, { status, at: now, note: next ? "Hotel proposed: " + next.note : "Alternative removed" }],
  } } };
}

export function removeGStay(p: OperationalProposal, serviceId: string): OperationalProposal {
  if (!p.gStays?.[serviceId]) return p;
  const { [serviceId]: _removed, ...rest } = p.gStays;
  return { ...p, gStays: rest };
}
