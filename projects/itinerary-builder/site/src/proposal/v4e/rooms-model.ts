/**
 * V4 · E rooms: each stay has its own rooms, guests and room types, and a family may be split
 * between hotels on the same nights.
 *
 * Split hotels are modelled as parallel stay services: two (or more) stay services on the same
 * day with the same nights, each holding the rooms booked at that hotel in its rate options
 * (`rateQuotes[serviceId].options.roomPlan`). We chose this over a hotel reference on each room
 * because everything that differs per hotel already hangs off a service: its vendor and rate card
 * pin, season prices, tax, markup, option (tier) membership and forking, the customer stay card,
 * and the booking sent to that supplier. A room-level hotel reference would make one service price
 * against several cards and break each of those. With parallel services, moving a room to another
 * hotel only moves its entry from one service's room plan to the other's.
 *
 * Records without a room plan keep the trip's rooms (`p.l.rooms`) and price exactly as before.
 */
import type { StayRoomChoice } from "../../supply/engine/types";
import type { AssignedRoom, OperationalProposal, Traveller } from "../l-types";
import type { Service } from "../model";
import { familiesOf, familyIdOf } from "../v4b/families-model";
import { servicesForTier } from "../v4b/tiers-model";
import { isVariantAH } from "../variant";
import { chargeLabels, priceBandOf, type ChargeKind, type PriceBand } from "./occupancy";

export type { StayRoomChoice } from "../../supply/engine/types";

/** The saved rate for a service. Read directly so staff and customer views need no V4 activation. */
const rateOf = (p: OperationalProposal, service: Pick<Service, "id">) => p.operations?.rateQuotes?.[service.id];

/** The stay's own room plan, if it has one (V4 · E). */
export function roomPlanOf(p: OperationalProposal, service: Pick<Service, "id">): StayRoomChoice[] | undefined {
  const options = p.operations?.rateQuotes?.[service.id]?.options;
  return options?.kind === "stay" ? options.roomPlan : undefined;
}

/** A first room plan for a new stay: the trip's rooms, with their saved child beds. */
export function defaultRoomPlan(p: OperationalProposal, roomIds?: readonly string[]): StayRoomChoice[] {
  return (p.l?.rooms ?? []).filter(({ id }) => !roomIds || roomIds.includes(id)).map((room) => ({
    id: room.id,
    travellerIds: [...room.travellerIds],
    childBeds: { ...room.childBeds },
    ...(isVariantAH() && room.beds && { beds: { ...room.beds } }),
  }));
}

/** The family a planned room belongs to: its first guest's family. */
export function roomFamilyId(p: OperationalProposal, room: Pick<StayRoomChoice, "travellerIds">): string {
  const first = p.l?.travellers.find(({ id }) => room.travellerIds.includes(id));
  return first ? familyIdOf(p, first) : familiesOf(p)[0].id;
}

/** Rooms at this property, as trip rooms: the stay's plan, else the trip's rooms it uses. */
export function stayRoomsOf(
  p: OperationalProposal,
  request: { roomPlan?: StayRoomChoice[]; roomIds?: string[] } | undefined,
): AssignedRoom[] {
  if (request?.roomPlan) {
    return request.roomPlan.map((room) => ({
      id: room.id,
      travellerIds: room.travellerIds,
      childBeds: room.childBeds ?? {},
      ...(room.beds && { beds: room.beds }),
      familyId: roomFamilyId(p, room),
    }));
  }
  const rooms = p.l?.rooms ?? [];
  return request?.roomIds ? rooms.filter(({ id }) => request.roomIds!.includes(id)) : rooms;
}

function stayRequest(p: OperationalProposal, service: Service) {
  const rate = rateOf(p, service);
  const request = rate?.mode !== "manual" && !rate?.blocker ? rate?.pin?.request : undefined;
  return request?.kind === "stay" ? request : undefined;
}

/** The nights a stay covers, as 1-based itinerary nights `[first, last]`. */
export function stayNights(p: OperationalProposal, service: Service): { startDay: number; nights: number } | undefined {
  const startDay = p.days.findIndex((day) => day.services.some(({ id }) => id === service.id)) + 1;
  if (!startDay) return undefined;
  const request = stayRequest(p, service);
  const selection = p.l?.selections[service.id];
  const nights = request?.nights ?? (selection ? selection.endDay - selection.startDay : 1);
  return { startDay, nights: Math.max(1, nights) };
}

/**
 * Stays that share these nights in the same option: the hotels a room can move between.
 * Includes the service itself; in itinerary order, so room numbers are the same from any of them.
 */
export function parallelStays(p: OperationalProposal, service: Service): Service[] {
  const span = stayNights(p, service);
  if (!span || service.type !== "Stay") return [service];
  const tiers = service.tierIds;
  const shared = (other: Service) => !tiers || !other.tierIds || other.tierIds.some((id) => tiers.includes(id));
  return p.days.flatMap(({ services }) => services).filter((other) => {
    if (other.id === service.id) return true;
    if (other.type !== "Stay" || other.optional || !shared(other)) return false;
    const range = stayNights(p, other);
    return range?.startDay === span.startDay && range.nights === span.nights;
  });
}

export interface PlannedRoomView {
  id: string;
  /** "Room 2": numbered across the hotels that share these nights. */
  label: string;
  serviceId: string;
  hotel: string;
  roomType: string;
  travellerIds: string[];
  guests: { id: string; name: string; band: PriceBand; bed?: "With bed" | "Without bed" }[];
  familyId: string;
}

export interface FamilyStayRooms {
  familyId: string;
  name: string;
  rooms: PlannedRoomView[];
  /** "2 rooms · Standard + Deluxe" */
  summary: string;
}

function roomTypeNames(p: OperationalProposal, service: Service): Map<number, string> {
  const pin = rateOf(p, service)?.pin;
  const names = new Map<number, string>();
  for (const line of pin?.result.lines ?? []) if (line.stayRoom) names.set(line.stayRoom.index, line.stayRoom.roomType);
  return names;
}

/** Rooms at one hotel, in plan order. */
export function roomsAtStay(p: OperationalProposal, service: Service, first = 1): PlannedRoomView[] {
  const request = stayRequest(p, service);
  const plan = roomPlanOf(p, service);
  const rooms = stayRoomsOf(p, plan ? { roomPlan: plan } : request);
  const types = roomTypeNames(p, service);
  const pin = rateOf(p, service)?.pin;
  const people = new Map((p.l?.travellers ?? []).map((person) => [person.id, person]));
  return rooms.map((room, index) => ({
    id: room.id,
    label: "Room " + (first + index),
    serviceId: service.id,
    hotel: service.title,
    roomType: plan?.[index]?.roomTypeName || types.get(index + 1) || pin?.roomType || "",
    travellerIds: room.travellerIds,
    familyId: familyIdOf(p, room),
    guests: room.travellerIds.flatMap((id) => {
      const person = people.get(id);
      return person ? [{
        id, name: person.name, band: priceBandOf(person),
        ...(person.category === "Child" && { bed: room.childBeds[id] ?? "Without bed" }),
      }] : [];
    }),
  }));
}

/** Every room booked on these nights, across the hotels that share them. */
export function roomsForNights(p: OperationalProposal, service: Service): PlannedRoomView[] {
  let next = 1;
  return parallelStays(p, service).flatMap((stay) => {
    const rooms = roomsAtStay(p, stay, next);
    next += rooms.length;
    return rooms;
  });
}

export function roomSummary(rooms: readonly Pick<PlannedRoomView, "roomType">[]): string {
  const types = [...new Set(rooms.map(({ roomType }) => roomType).filter(Boolean))];
  return [rooms.length + (rooms.length === 1 ? " room" : " rooms"), types.join(" + ")].filter(Boolean).join(" · ");
}

/** Each family's rooms on a stay's nights, across hotels (a family may be split between hotels). */
export function familyRoomsForStay(p: OperationalProposal, service: Service): FamilyStayRooms[] {
  const rooms = roomsForNights(p, service);
  return familiesOf(p).flatMap(({ id, name }) => {
    const own = rooms.filter((room) => room.familyId === id);
    return own.length ? [{ familyId: id, name, rooms: own, summary: roomSummary(own) }] : [];
  });
}

/** The first stay of an option, for trip-level summaries. */
export function firstStayOf(p: OperationalProposal, tierId?: string): Service | undefined {
  return servicesForTier(p, tierId).find((service) => service.type === "Stay" && !service.optional);
}

/** "2 rooms · Standard + Deluxe" for a family on the option's first stay. */
export function familyRoomSummary(p: OperationalProposal, familyId: string, tierId?: string): string | undefined {
  const stay = firstStayOf(p, tierId);
  return stay ? familyRoomsForStay(p, stay).find((family) => family.familyId === familyId)?.summary : undefined;
}

export interface RoomCost {
  roomId: string;
  /** Hotel charge for the room over its nights, tax included (staff only: never on customer pages). */
  total: number | null;
  nights: number;
  charges: { kind: ChargeKind; label: string; amount: number | null }[];
}

/** Staff-only room prices from a stay's pinned quote. */
export function roomCostsForStay(p: OperationalProposal, service: Service): RoomCost[] {
  const pin = rateOf(p, service)?.pin;
  const request = pin?.request;
  if (!pin || request?.kind !== "stay") return [];
  const tax = new Map(pin.result.taxRows.map((row) => [row.lineId, row.added ?? 0]));
  const allocations = request.roomAllocations ?? [];
  return allocations.map((allocation, index) => {
    const lines = pin.result.lines.filter(({ stayRoom }) => stayRoom?.index === index + 1);
    const missing = lines.some(({ amount }) => amount === null);
    const kinds = new Map<ChargeKind, number | null>();
    for (const line of lines) {
      const kind = chargeKindOf(line.label, line.taxScope, line.category, line.guestBed, line.stayRoom?.occupancy);
      const amount = line.amount === null ? null : line.amount + (tax.get(line.id) ?? 0);
      const before = kinds.get(kind);
      kinds.set(kind, before === null || amount === null ? null : (before ?? 0) + amount);
    }
    return {
      roomId: allocation.id ?? String(index + 1),
      total: missing ? null : lines.reduce((sum, line) => sum + (line.amount ?? 0) + (tax.get(line.id) ?? 0), 0),
      nights: request.nights,
      charges: [...kinds].map(([kind, amount]) => ({ kind, label: chargeLabels[kind], amount })),
    };
  });
}

function chargeKindOf(
  label: string, scope: string, category?: string, bed?: string, occupancy?: string,
): ChargeKind {
  if (scope === "room") return occupancy === "Single occupancy" ? "single" : "room";
  if (category === "adult") return "extra-adult";
  if (category === "infant") return "infant";
  return bed === "extra-bed" || label.startsWith("Child with bed") ? "child-with-bed" : "child-without-bed";
}

/** People who are not in any room at this stay's hotels on its nights. */
export function unplacedForNights(p: OperationalProposal, service: Service): Traveller[] {
  const placed = new Set(roomsForNights(p, service).flatMap(({ travellerIds }) => travellerIds));
  return (p.l?.travellers ?? []).filter(({ id }) => !placed.has(id));
}
