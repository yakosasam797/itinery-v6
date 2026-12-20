import type { SupplyData } from "../../supply";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { OperationalProposal } from "../l-types";
import { operations } from "../operations-model";
import { familyIdOf } from "../v4b/families-model";
import { servicesForTier } from "../v4b/tiers-model";
import { defaultRoomPlan, roomPlanOf } from "../v4e/rooms-model";
import { isVariantAH, isVariantQ, isVariantR } from "../variant";
import type { StayRequirementDraft } from "../v4g-ui/requirement";
import { bedForRoomGuest } from "../v4q/rooming";

export function otherStayAssignments(p: OperationalProposal, tierId: string, excluded: string | undefined, from: string, to: string) {
  return servicesForTier(p, tierId).flatMap((service) => {
    const stay = service.customerStay;
    if (service.id === excluded || service.optional || service.type !== "Stay" || !stay
      || stay.checkIn >= to || stay.checkOut <= from) return [];
    const travellerIds = (roomPlanOf(p, service) ?? defaultRoomPlan(p)).flatMap((room) => room.travellerIds);
    return travellerIds.length ? [{ service, travellerIds }] : [];
  });
}

export function availableRooms(p: OperationalProposal, unavailable: ReadonlySet<string>) {
  const people = new Map(p.l?.travellers.map((traveller) => [traveller.id, traveller]));
  const roomsById = new Map(p.l?.rooms.map((room) => [room.id, room]));
  return defaultRoomPlan(p).map((room) => {
    const travellerIds = room.travellerIds.filter((id) => !unavailable.has(id));
    const childBeds = Object.fromEntries(travellerIds.flatMap((id) => {
      const guest = people.get(id);
      return guest?.category === "Child" ? [[id, room.childBeds?.[id] ?? (/without bed|shares/i.test(guest.needs) ? "Without bed" : "With bed")]] : [];
    }));
    const requestedBeds = isVariantQ() ? roomsById.get(room.id)?.beds : undefined;
    const beds = requestedBeds && Object.fromEntries(Object.entries(requestedBeds).filter(([id]) => travellerIds.includes(id)));
    return { ...room, travellerIds, childBeds, ...(beds && { beds }) } satisfies StayRoomChoice;
  }).filter(({ travellerIds }) => travellerIds.length > 0);
}

export function roomSetupIssue(p: OperationalProposal, rooms: StayRoomChoice[], unavailable: ReadonlySet<string>, requireRoomTypes = false) {
  if (!rooms.length || rooms.some(({ travellerIds }) => !travellerIds.length)) return "Assign guests to every room before saving.";
  const ids = rooms.flatMap(({ travellerIds }) => travellerIds);
  if (new Set(ids).size !== ids.length) return "Each traveller can only be assigned to one room on this stay.";
  const travellers = new Map(p.l?.travellers.map((traveller) => [traveller.id, traveller]));
  if (ids.some((id) => !travellers.has(id))) return "Review the room list. A traveller has been removed from the proposal.";
  if (ids.some((id) => unavailable.has(id))) return "Move these travellers out of their other hotel before assigning them here.";
  if (isVariantAH() && roomsMixFamilies(p, rooms))
    return "Keep the travellers in each room in the same family.";
  if (requireRoomTypes && rooms.some((room) => !room.roomTypeName?.trim())) return "Enter the room type for every room.";
}

export function roomsMixFamilies(p: OperationalProposal, rooms: readonly { travellerIds: readonly string[] }[]) {
  const familyByTraveller = new Map(p.l?.travellers.map((traveller) => [traveller.id, familyIdOf(p, traveller)]));
  return rooms.some(({ travellerIds }) => new Set(travellerIds.flatMap((id) => familyByTraveller.get(id) ?? [])).size > 1);
}

const normalize = (value: string) => value.trim().toLowerCase();

export function applyStayRoomPlan(p: OperationalProposal, serviceId: string, plan: StayRoomChoice[], supply?: SupplyData): OperationalProposal {
  const service = p.days.flatMap(({ services }) => services).find(({ id }) => id === serviceId);
  if (!service?.customerStay || !p.l) return p;
  const types = supply?.suppliers.flatMap((supplier) => supplier.kind === "stay" && normalize(supplier.name) === normalize(service.title)
    ? supplier.roomTypes : []) ?? [];
  const roomPlan = plan.map((room) => {
    const name = room.roomTypeName?.trim() || service.customerStay!.roomType;
    const match = types.find(({ id, name: type }) => id === name || normalize(type) === normalize(name));
    return {
      ...room, roomTypeName: name,
      // An explicit unmatched room name must not resolve to another room on the rate card.
      roomTypeId: name ? match?.id ?? name : room.roomTypeId,
      childBeds: Object.fromEntries(Object.entries(room.childBeds ?? {}).filter(([id]) => room.travellerIds.includes(id))),
      ...(room.beds && { beds: Object.fromEntries(Object.entries(room.beds).filter(([id]) => room.travellerIds.includes(id))) }),
    };
  });
  const ops = operations(p);
  const rate = ops.rateQuotes?.[serviceId];
  const previous = rate?.options?.kind === "stay" ? rate.options : undefined;
  const selection = p.l.selections[serviceId];
  return {
    ...p,
    days: p.days.map((day) => ({
      ...day, services: day.services.map((line) => line.id === serviceId ? {
        ...line, customerStay: {
          ...line.customerStay!, rooms: roomPlan.length,
          roomType: [...new Set(roomPlan.map(({ roomTypeName }) => roomTypeName).filter(Boolean))].join(" + "),
        },
      } : line),
    })),
    l: { ...p.l, selections: {
      ...p.l.selections,
      ...(selection && { [serviceId]: { ...selection, participantIds: roomPlan.flatMap(({ travellerIds }) => travellerIds) } }),
    } },
    operations: { ...ops, rateQuotes: {
      ...ops.rateQuotes, [serviceId]: { ...rate, options: { ...previous, kind: "stay", roomPlan } },
    } },
  };
}

export function stayInquiryRooms(p: OperationalProposal, rooms: StayRoomChoice[]): StayRequirementDraft["rooms"] {
  return rooms.map((room, index) => ({
    id: room.id,
    familyId: p.l?.travellers.find(({ id }) => room.travellerIds.includes(id))?.familyId ?? "family",
    label: room.roomTypeName?.trim() || `Room ${index + 1}`,
    occupants: room.travellerIds.flatMap((id) => {
      const guest = p.l?.travellers.find((traveller) => traveller.id === id);
      if (!guest) return [];
      const category = guest.category === "Adult" ? "adult" : guest.category === "Infant" ? "infant" : "child";
      const bed = isVariantR() ? bedForRoomGuest(room, guest) : room.beds?.[id] ?? (category === "infant" ? "shares" : category === "adult" ? "own"
        : room.childBeds?.[id] === "With bed" ? "extra-bed" : "cnb");
      return [{ id, travellerId: id, name: guest.name, category, bed, age: guest.age }];
    }),
  }));
}
