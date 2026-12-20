import type { OperationalProposal, Traveller } from "../../proposal/l-types";
import type { Service } from "../../proposal/model";
import { addDays, daysBetween } from "../dates";
import type { RateCard, RateCardFor } from "../types";
import { natural, normalize, positiveInt } from "./shared";
import type {
  ActivityOptions,
  ActivityRequest,
  Party,
  ProposalOptions,
  QuoteRequest,
  StayGuestRoom,
  StayOptions,
  StayRequest,
  TransportOptions,
  TransportRequest,
  VisaOptions,
  VisaRequest,
} from "./types";

type Proposal = OperationalProposal & { currency?: string };
type Options<T> = Partial<T> & { currency?: string };

function namedParty(travellers: Traveller[]): Party {
  return {
    travellerIds: {
      adult: travellers.filter(({ category }) => category === "Adult").map(({ id }) => id),
      child: travellers.filter(({ category }) => category === "Child").map(({ id }) => id),
      infant: travellers.filter(({ category }) => category === "Infant").map(({ id }) => id),
    },
    adults: travellers.filter((row) => row.category === "Adult").length,
    adultAges: travellers
      .filter((row) => row.category === "Adult")
      .map(({ age }) => age),
    children: travellers
      .filter((row) => row.category === "Child")
      .map(({ age }) => ({ age })),
    infants: travellers.filter((row) => row.category === "Infant").length,
  };
}

function proposalParty(proposal: Proposal, participants?: string[]): Party {
  if (proposal.l?.travellers.length) {
    const travellers = proposal.l.travellers.filter(
      ({ id }) => !participants || participants.includes(id),
    );
    return namedParty(travellers);
  }
  const children = proposal.children ?? 0;
  const infants = proposal.infants ?? 0;
  const childAges =
    proposal.operations?.rooms.flatMap(({ childAges }) => childAges) ?? [];
  return {
    adults: proposal.travelers - children - infants,
    children:
      natural(children) && children <= proposal.travelers
        ? Array.from({ length: children }, (_, index) => ({
            age: childAges[index] ?? null,
          }))
        : [],
    infants,
  };
}

function proposalRooming(
  proposal: Proposal,
  service: Service,
  blockers: string[],
  options: Options<StayOptions>,
): StayGuestRoom[] | undefined {
  const details = proposal.l;
  if (details?.travellers.length && details.rooms.length) {
    const ids = details.rooms.flatMap((room) => room.travellerIds);
    if (
      ids.length !== details.travellers.length ||
      new Set(ids).size !== ids.length ||
      details.travellers.some((row) => !ids.includes(row.id))
    ) {
      blockers.push("Assign each traveller to exactly one room.");
    }
    const selected = options.roomIds === undefined
      ? details.rooms
      : details.rooms.filter(({ id }) => options.roomIds?.includes(id));
    if (options.roomIds && (!selected.length || selected.length !== options.roomIds.length))
      blockers.push("Select the saved rooms that are staying at this property.");
    return selected.map((room) => {
      const assigned = details.travellers.filter(({ id }) =>
        room.travellerIds.includes(id),
      );
      return {
        ...namedParty(assigned),
        id: room.id,
        roomTypeId: options.roomTypesById?.[room.id],
        children: assigned
          .filter((row) => row.category === "Child")
          .map(({ id, age, needs }) => ({
            age,
            bed:
              (details.selections[service.id]?.childBeds?.[id] ??
                room.childBeds[id] ??
                (/proper bed|extra bed/i.test(needs)
                  ? "With bed"
                  : "Without bed")) === "With bed"
                ? "extra-bed"
                : "no-bed",
          })),
      };
    });
  }
  if (proposal.operations?.rooms.length) {
    return proposal.operations.rooms.map((room) => ({
      id: room.id,
      adults: room.adults,
      infants: room.infants,
      children: room.childAges.map((age) => ({
        age,
        bed: room.childBeds === "With bed" ? "extra-bed" : "no-bed",
      })),
    }));
  }
  return undefined;
}

/** V4 · E: the stay's own rooms. Occupancy is the staff's call, so only unknown or repeated guests block. */
function plannedRooming(
  proposal: Proposal,
  plan: NonNullable<StayOptions["roomPlan"]>,
  blockers: string[],
): StayGuestRoom[] {
  const travellers = proposal.l?.travellers ?? [];
  const ids = plan.flatMap(({ travellerIds }) => travellerIds);
  if (new Set(ids).size !== ids.length || ids.some((id) => !travellers.some((row) => row.id === id)))
    blockers.push("Place each traveller in one room at this property.");
  return plan.map((room) => {
    const assigned = travellers.filter(({ id }) => room.travellerIds.includes(id));
    return {
      ...namedParty(assigned),
      id: room.id,
      roomTypeId: room.roomTypeId,
      beds: room.beds,
      children: assigned
        .filter((row) => row.category === "Child")
        .map(({ id, age }) => ({ age, bed: room.beds?.[id] === "extra-bed" || room.beds?.[id] === "own"
          || (!room.beds?.[id] && room.childBeds?.[id] === "With bed") ? "extra-bed" : "no-bed" })),
    };
  });
}

function consecutiveNights(proposal: Proposal, index: number): number {
  if (index < 0) return 0;
  const location = normalize(proposal.days[index].location);
  let end = index + 1;
  while (
    location &&
    end < proposal.days.length &&
    normalize(proposal.days[end].location) === location
  )
    end++;
  return Math.max(1, Math.min(end - index, proposal.days.length - index - 1));
}

function matchingId(
  rows: { id: string; name: string }[],
  wanted: string | undefined,
): string | undefined {
  if (!wanted) return undefined;
  const matches = rows.filter(
    (row) => row.id === wanted || normalize(row.name) === normalize(wanted),
  );
  return matches.length === 1 ? matches[0].id : undefined;
}

export function requestFromProposal(
  proposal: Proposal,
  service: Service,
  card: RateCardFor<"stay">,
  options?: Options<StayOptions>,
): StayRequest;
export function requestFromProposal(
  proposal: Proposal,
  service: Service,
  card: RateCardFor<"transport">,
  options?: Options<TransportOptions>,
): TransportRequest;
export function requestFromProposal(
  proposal: Proposal,
  service: Service,
  card: RateCardFor<"activity">,
  options?: Options<ActivityOptions>,
): ActivityRequest;
export function requestFromProposal(
  proposal: Proposal,
  service: Service,
  card: RateCardFor<"visa">,
  options?: Options<VisaOptions>,
): VisaRequest;
export function requestFromProposal(
  proposal: Proposal,
  service: Service,
  card: RateCard,
  options?: ProposalOptions,
): QuoteRequest;
export function requestFromProposal(
  proposal: Proposal,
  service: Service,
  card: RateCard,
  options: Options<
    StayOptions | TransportOptions | ActivityOptions | VisaOptions
  > = {},
): QuoteRequest {
  const index = proposal.days.findIndex((day) =>
    day.services.some(({ id }) => id === service.id),
  );
  const date = index < 0 ? "" : addDays(proposal.start, index);
  const inputBlockers: string[] = [];
  if (index < 0)
    inputBlockers.push("Add this service to a dated itinerary day.");
  if ("kind" in options && options.kind !== card.kind)
    inputBlockers.push(
      "The selected pricing options do not match this rate card.",
    );
  const expected = {
    stay: ["Stay"],
    transport: ["Transfer"],
    activity: ["Experience"],
    visa: ["Visa", "Extra"],
  };
  if (
    !expected[card.kind].some(
      (kind) => normalize(kind) === normalize(service.type),
    )
  ) {
    inputBlockers.push(
      "This rate card does not price the itinerary service type.",
    );
  }
  const named = proposal.l?.travellers;
  if (
    named?.length &&
    (named.length !== proposal.travelers ||
      new Set(named.map((row) => row.id)).size !== named.length)
  ) {
    inputBlockers.push(
      "Save one traveller record for each member of the proposal.",
    );
  }
  const facts = proposal.operations?.facts[service.id];
  const selection = proposal.l?.selections[service.id];
  const base = {
    date,
    currency: options.currency ?? proposal.currency ?? "INR",
    inputBlockers,
  };
  const party = proposalParty(proposal);

  switch (card.kind) {
    case "stay": {
      const stay = options as Options<StayOptions>;
      const { pricing } = card;
      const storedSpan = [selection, facts].find(
        (row) =>
          row?.startDay === index + 1 && positiveInt(row.endDay - row.startDay),
      );
      const customerStay = service.customerStay;
      const plan = stay.roomPlan && plannedRooming(proposal, stay.roomPlan, inputBlockers);
      const roomAllocations = stay.roomAllocations ?? plan ?? proposalRooming(proposal, service, inputBlockers, stay);
      const roomGuests = stay.roomIds !== undefined
        ? proposal.l?.rooms.filter(({ id }) => stay.roomIds?.includes(id)).flatMap(({ travellerIds }) => travellerIds)
        : undefined;
      const nights =
        stay.nights ??
        (storedSpan ? storedSpan.endDay - storedSpan.startDay : undefined) ??
        (customerStay?.checkIn === date &&
        positiveInt(daysBetween(date, customerStay.checkOut))
          ? daysBetween(date, customerStay.checkOut)
          : consecutiveNights(proposal, index));
      const planGuests = stay.roomPlan?.flatMap(({ travellerIds }) => travellerIds);
      return {
        ...stay,
        ...base,
        kind: "stay",
        nights,
        ...(plan && { occupancy: "bands" as const }),
        party: planGuests ? proposalParty(proposal, planGuests) : roomGuests ? proposalParty(proposal, roomGuests) : party,
        rooms:
          (plan ? plan.length : undefined) ??
          (stay.roomIds !== undefined ? roomAllocations?.length : undefined) ??
          proposal.rooms ?? stay.roomAllocations?.length ??
          (proposal.l?.rooms.length || proposal.operations?.rooms.length || 1),
        roomAllocations,
        roomTypeId:
          stay.roomTypeId ??
          matchingId(pricing.roomTypes, selection?.tierId) ??
          matchingId(
            pricing.roomTypes,
            facts?.roomType || customerStay?.roomType,
          ) ??
          pricing.roomTypes[0]?.id ??
          "",
        mealPlanId:
          stay.mealPlanId ??
          matchingId(
            pricing.mealPlans,
            facts?.mealPlan || customerStay?.mealPlan,
          ) ??
          pricing.mealPlans[0]?.id ??
          "",
      };
    }
    case "transport": {
      const transport = options as Options<TransportOptions>;
      const { pricing } = card;
      const vehicles = transport.vehicles ?? selection?.vehicles ?? 1;
      const passengers = party.adults + party.children.length + party.infants;
      const bags =
        transport.bags ??
        (selection ? selection.bags + Math.ceil(selection.handBags / 2) : 0);
      const vehicle = pricing.vehicles.find(
        (row) =>
          row.seats * vehicles >= passengers + (transport.guideSeats ?? 0) &&
          row.bags * vehicles >= bags,
      );
      const endpointsGiven = Boolean(
        transport.from || transport.to || facts?.pickup || facts?.dropoff,
      );
      const soleRoute =
        pricing.method === "fixed-transfer" &&
        pricing.routes.length === 1 &&
        !endpointsGiven
          ? pricing.routes[0]
          : undefined;
      const endDay = selection?.endDay ?? facts?.endDay;
      const endDate =
        transport.endDate ??
        (endDay && endDay > index + 1
          ? addDays(proposal.start, endDay - 1)
          : undefined);
      return {
        ...transport,
        ...base,
        kind: "transport",
        method: transport.method ?? pricing.method,
        passengers,
        vehicles,
        bags,
        endDate,
        vehicleId:
          transport.vehicleId ??
          matchingId(pricing.vehicles, selection?.tierId) ??
          vehicle?.id ??
          "",
        routeId: transport.routeId ?? soleRoute?.id,
        from: transport.from || facts?.pickup || undefined,
        to: transport.to || facts?.dropoff || undefined,
        pickupTime:
          transport.pickupTime ??
          (/^\d{2}:\d{2}$/.test(service.time) ? service.time : undefined),
      };
    }
    case "activity": {
      const activity = options as Options<ActivityOptions>;
      const participants = activity.participantIds ?? selection?.participantIds;
      if (
        participants &&
        (new Set(participants).size !== participants.length ||
          participants.some((id) => !named?.some((row) => row.id === id)))
      )
        inputBlockers.push(
          "Select valid activity participants from the proposal.",
        );
      return {
        ...activity,
        ...base,
        kind: "activity",
        party: proposalParty(proposal, participants),
        optionId:
          activity.optionId ??
          matchingId(card.pricing.options, selection?.tierId) ??
          card.pricing.options[0]?.id ??
          "",
      };
    }
    case "visa": {
      const visa = options as Options<VisaOptions>;
      return {
        ...visa,
        ...base,
        kind: "visa",
        party,
        productId: visa.productId ?? card.pricing.products[0]?.id ?? "",
      };
    }
  }
}
