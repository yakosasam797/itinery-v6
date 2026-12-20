import type { SupplyData } from "../../supply";
import { addDays, dateLabel, isCivilDate } from "../../supply/dates";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { servicesForTier } from "../v4b/tiers-model";
import { roomPlanOf, stayRoomsOf } from "../v4e/rooms-model";
import { makeDifferentIn } from "../v4j/options";
import { applyStayRoomPlan, availableRooms, roomsMixFamilies, roomSetupIssue } from "../v4p/stay-rooms";
import { bedForRoomGuest } from "../v4q/rooming";
import { isVariantAH } from "../variant";

function stayPricingOptions(proposal: OperationalProposal, service: Service) {
  const options = proposal.operations?.rateQuotes?.[service.id]?.options;
  return options?.kind === "stay" ? options : undefined;
}

function plannedStays(proposal: OperationalProposal, optionId: string) {
  return servicesForTier(proposal, optionId).flatMap((service) => {
    if (service.type !== "Stay" || service.optional) return [];
    const scope = proposal.l?.selections[service.id] ?? proposal.operations?.facts[service.id];
    const checkIn = service.customerStay?.checkIn || (scope ? addDays(proposal.start, scope.startDay - 1) : "");
    const checkOut = service.customerStay?.checkOut || (scope ? addDays(proposal.start, scope.endDay - 1) : "");
    if (!isCivilDate(checkIn) || !isCivilDate(checkOut) || checkOut <= checkIn) return [];
    const options = stayPricingOptions(proposal, service);
    const allocated = options?.roomAllocations?.flatMap(({ travellerIds }) => travellerIds
      ? [{ travellerIds: Object.values(travellerIds).flat() }] : []);
    const rooms = options?.roomPlan ?? (allocated?.length ? allocated : undefined)
      ?? (proposal.lRoomsPlanned === false && !options?.roomIds ? [] : stayRoomsOf(proposal, options));
    return [{ service, checkIn, checkOut, travellerIds: rooms.flatMap(({ travellerIds }) => travellerIds),
      mixedFamilies: isVariantAH() && roomsMixFamilies(proposal, rooms),
      needsRoomTypes: options?.roomPlan?.some((room) => !room.roomTypeName?.trim()),
    }];
  });
}

export function costingStayRooming(proposal: OperationalProposal, service: Service, optionId: string) {
  const stay = service.customerStay;
  const otherStays = stay ? plannedStays(proposal, optionId).filter(({ service: other, checkIn, checkOut }) =>
    other.id !== service.id && checkIn < stay.checkOut && checkOut > stay.checkIn) : [];
  const unavailable = new Set(otherStays.flatMap(({ travellerIds }) => travellerIds));
  const saved = roomPlanOf(proposal, service);
  const legacyRoomIds = stayPricingOptions(proposal, service)?.roomIds;
  const defaultType = stay?.roomType.includes(" + ") ? undefined : stay?.roomType;
  const rooms = saved ?? availableRooms(proposal, unavailable)
    .filter(({ id }) => !legacyRoomIds || legacyRoomIds.includes(id))
    .map((room) => ({ ...room, roomTypeName: defaultType }));
  return { rooms, saved: Boolean(saved), otherStays, unavailable };
}

/** Require lodging for the requested itinerary nights, or only the nights staff explicitly added. */
export function costingStayCoverageIssues(proposal: OperationalProposal, optionId: string): string[] {
  const travellers = proposal.l?.travellers;
  if (!travellers?.length || !isCivilDate(proposal.start)) return [];
  const requested = proposal.lServicesNeeded?.includes("hotels") ?? proposal.l?.coverage.hotels;
  const stays = plannedStays(proposal, optionId);
  const issues = stays.flatMap(({ service, needsRoomTypes, mixedFamilies }) => [
    ...(needsRoomTypes ? [`${service.title} · Enter the room type for every room.`] : []),
    ...(mixedFamilies ? [`${service.title} · Review Room assignments. Keep the travellers in each room in the same family.`] : []),
  ]);

  for (let index = 0; index < proposal.days.length - 1; index++) {
    const night = addDays(proposal.start, index);
    const overnight = stays.filter(({ checkIn, checkOut }) => checkIn <= night && night < checkOut);
    if (!requested && !overnight.length) continue;

    const assigned = new Map<string, number>();
    for (const { travellerIds } of overnight) {
      for (const id of travellerIds) assigned.set(id, (assigned.get(id) ?? 0) + 1);
    }
    const missing = travellers.filter(({ id }) => !assigned.has(id)).length;
    const overlap = travellers.filter(({ id }) => (assigned.get(id) ?? 0) > 1).length;
    const place = `Night of ${dateLabel(night)}`;
    if (missing) issues.push(`${place} · ${missing} ${missing === 1 ? "traveller needs a room" : "travellers need rooms"}.`);
    if (overlap) issues.push(`${place} · ${overlap} ${overlap === 1 ? "traveller is" : "travellers are"} assigned to more than one room.`);
  }
  return issues;
}

export function updateCostingStayRooms(proposal: OperationalProposal, optionId: string, serviceId: string, rooms: StayRoomChoice[], supply?: SupplyData) {
  const stay = servicesForTier(proposal, optionId).find(({ id }) => id === serviceId);
  if (stay?.type !== "Stay" || !stay.customerStay || !proposal.l) throw new Error("Choose a stay in this proposal option.");
  const { unavailable } = costingStayRooming(proposal, stay, optionId);
  const issue = roomSetupIssue(proposal, rooms, unavailable, true);
  if (issue) throw new Error(issue);

  const children = proposal.l.travellers.filter(({ category }) => category === "Child");
  const roomPlan = rooms.map((room) => ({
    ...room,
    childBeds: Object.fromEntries(children.flatMap((child) => {
      if (!room.travellerIds.includes(child.id)) return [];
      const bed = bedForRoomGuest(room, child);
      return [[child.id, bed === "own" || bed === "extra-bed" ? "With bed" as const : "Without bed" as const]];
    })),
  }));
  const { proposal: optionProposal, service } = makeDifferentIn(proposal, serviceId, optionId);
  const next = applyStayRoomPlan(optionProposal, service.id, roomPlan, supply);

  // A pinned supplier calculation was approved for the old rooms. The attached card stays available for repricing.
  const operations = next.operations!;
  const quotes = operations.rateQuotes!;
  const { pin: _oldPin, blocker: _oldBlocker, options, ...quote } = quotes[service.id];
  if (options?.kind !== "stay") throw new Error("Could not save these rooms.");
  const { roomAllocations: _oldAllocations, roomIds: _oldRoomIds, roomTypesById: _oldTypes, ...roomOptions } = options;
  return {
    serviceId: service.id,
    proposal: { ...next, operations: { ...operations, ratesReviewed: false,
      rateQuotes: { ...quotes, [service.id]: { ...quote, options: roomOptions } },
    } },
  };
}
