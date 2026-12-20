import {
  addDays,
  containsDate,
  dateLabel,
  periodConflicts,
  resolvePeriod,
  validRange,
  weekday,
} from "../dates";
import type { GuestBed, GuestRule, RateCardFor, RoomType } from "../types";
import {
  isAmount,
  nonnegative,
  partySize,
  positiveInt,
  quoteContext,
  validParty,
  type QuoteContext,
} from "./shared";
import { quoteBandedRooms } from "./stay-bands";
import type { QuoteResult, StayGuestRoom, StayRequest } from "./types";

function fallbackRooms(
  request: StayRequest,
  roomType: RoomType,
): StayGuestRoom[] {
  const { party, rooms } = request;
  const result: StayGuestRoom[] = Array.from({ length: rooms }, (_, index) => ({
    adults:
      Math.floor(party.adults / rooms) + Number(index < party.adults % rooms),
    children: [],
    infants: 0,
  }));
  for (const child of party.children) {
    const room = result
      .slice()
      .sort(
        (a, b) =>
          partySize(a) - partySize(b) ||
          Math.max(0, a.adults - roomType.baseOccupancy) -
            Math.max(0, b.adults - roomType.baseOccupancy),
      )[0];
    room.children.push({ ...child, bed: child.bed ?? "no-bed" });
  }
  for (let index = 0; index < party.infants; index++) {
    result.slice().sort((a, b) => partySize(a) - partySize(b))[0].infants++;
  }
  return result;
}

function matchesBed(rule: GuestRule, bed: GuestBed): boolean {
  return (
    rule.bed === bed ||
    (bed === "no-bed" && (rule.bed === "existing-bed" || rule.bed === "cot"))
  );
}

function scoreRule(rule: GuestRule): number {
  return (
    Number(Boolean(rule.roomTypeId)) +
    Number(Boolean(rule.mealPlanId)) +
    Number(Boolean(rule.seasonId))
  );
}

export function quoteStay(
  card: RateCardFor<"stay">,
  request: StayRequest,
): QuoteResult {
  const quote = quoteContext(card, request);
  const { pricing } = card;
  if (!quote.canPrice) return quote.result();
  if (
    !positiveInt(request.nights) ||
    request.nights > 366 ||
    !positiveInt(request.rooms) ||
    !validParty(request.party)
  ) {
    quote.blockers.push(
      "Enter 1–366 nights, a room count and a valid guest party.",
    );
    return quote.result();
  }
  const dates = Array.from({ length: request.nights }, (_, index) =>
    addDays(request.date, index),
  );
  if (!quote.dates(dates)) return quote.result();

  for (const rule of pricing.minimumNights) {
    if (!validRange(rule) || !positiveInt(rule.nights))
      quote.blockers.push(
        "A minimum-night rule needs valid dates and a night count.",
      );
    else if (
      dates.some((date) => containsDate(rule, date)) &&
      request.nights < rule.nights
    ) {
      quote.unavailable(
        "A " +
          rule.nights +
          "-night minimum applies from " +
          dateLabel(rule.from) +
          " to " +
          dateLabel(rule.to) +
          ".",
      );
    }
  }
  const conflicts = periodConflicts(pricing.seasons);
  if (conflicts.length) {
    quote.blockers.push(...conflicts);
    return quote.result();
  }
  if (request.occupancy === "bands") {
    // V4 · E: per-room occupancy pricing without occupancy limits.
    quoteBandedRooms(quote, card, request, dates);
    addSupplements(quote, card, request, dates);
    return quote.result();
  }

  const defaultRoom = pricing.roomTypes.find(
    (room) => room.id === request.roomTypeId,
  );
  const roomingIssues: NonNullable<QuoteResult["roomingIssues"]> = [];
  const roomBlocker = (message: string, suggestedRooms?: number) => {
    roomingIssues.push({ message, suggestedRooms });
    quote.blockers.push(message);
  };
  const result = (): QuoteResult =>
    roomingIssues.length ? { ...quote.result(), roomingIssues } : quote.result();
  if (!request.roomAllocations) {
    if (!defaultRoom) {
      quote.blockers.push("Choose a room type offered by the card.");
      return result();
    }
    const guests = partySize(request.party);
    if (guests > request.rooms * defaultRoom.maxOccupancy) {
      const rooms = Math.ceil(guests / defaultRoom.maxOccupancy);
      roomBlocker(`${defaultRoom.name} sleeps up to ${defaultRoom.maxOccupancy}. ${guests} guests need ${rooms} rooms.`, rooms);
    } else if (request.rooms > request.party.adults) {
      roomBlocker("Assign at least one adult to each room.");
    }
    if (roomingIssues.length) return result();
  }
  const allocations =
    request.roomAllocations ??
    (defaultRoom ? fallbackRooms(request, defaultRoom) : []);
  const used = allocations.reduce(
    (party, room) => ({
      adults: party.adults + room.adults,
      infants: party.infants + room.infants,
      children: party.children.concat(room.children.map((child) => child.age)),
    }),
    { adults: 0, infants: 0, children: [] as Array<number | null> },
  );
  const ages = (children: Array<number | null>) =>
    children.slice().sort((a, b) => (a ?? -1) - (b ?? -1));
  if (
    allocations.length !== request.rooms ||
    used.adults !== request.party.adults ||
    used.infants !== request.party.infants ||
    JSON.stringify(ages(used.children)) !==
      JSON.stringify(ages(request.party.children.map((child) => child.age)))
  ) {
    roomBlocker("Assign each traveller to one of the selected rooms.");
    return result();
  }

  const roomOptions = allocations.map((allocation, index) => {
    const room = pricing.roomTypes.find(
      (row) => row.id === (allocation.roomTypeId ?? request.roomTypeId),
    );
    const meal = pricing.mealPlans.find(
      (row) => row.id === (allocation.mealPlanId ?? request.mealPlanId),
    );
    if (!room || !meal) {
      quote.blockers.push(
        "Choose a room type and meal plan offered by the card for room " +
          (index + 1) +
          ".",
      );
      return null;
    }
    const extraAdults = Math.max(0, allocation.adults - room.baseOccupancy);
    const beds =
      extraAdults +
      allocation.children.filter((child) => child.bed === "extra-bed").length;
    const label = "Room " + (index + 1);
    if (allocation.adults < 1) {
      roomBlocker(`${label} needs at least one adult.`);
    } else if (!validParty(allocation)) {
      roomBlocker(`${label} needs a valid guest assignment.`);
    } else if (partySize(allocation) > room.maxOccupancy) {
      roomBlocker(`${label} has ${partySize(allocation)} guests. ${room.name} allows up to ${room.maxOccupancy} per room.`);
    } else if (allocation.adults > (room.maxAdults ?? room.maxOccupancy)) {
      roomBlocker(`${label} has ${allocation.adults} adults. ${room.name} allows up to ${room.maxAdults ?? room.maxOccupancy} adults per room.`);
    } else if (allocation.children.length > (room.maxChildren ?? room.maxOccupancy)) {
      roomBlocker(`${label} has ${allocation.children.length} children. ${room.name} allows up to ${room.maxChildren ?? room.maxOccupancy} children per room.`);
    } else if (beds > room.maxExtraBeds) {
      roomBlocker(`${label} needs ${beds} extra beds. ${room.name} allows ${room.maxExtraBeds === 0 ? "none" : `up to ${room.maxExtraBeds}`}.`);
    }
    return { allocation, index, room, meal, extraAdults };
  });

  for (const date of dates) {
    const season = resolvePeriod(pricing.seasons, date);
    if (!season) {
      quote.blockers.push("No season covers " + dateLabel(date) + ".");
      continue;
    }
    const day = weekday(date);
    const multiplier = pricing.weekdayMultipliers?.[day] ?? 1;
    for (const option of roomOptions) {
      if (!option) continue;
      const { allocation, index, room, meal, extraAdults } = option;
      const label = room.name + " · " + meal.id;
      const single =
        pricing.singleOccupancyPrices?.[room.id]?.[meal.id]?.[season.id];
      const base =
        allocation.adults === 1 && single !== undefined
          ? single
          : pricing.prices[room.id]?.[meal.id]?.[season.id];
      const uplift =
        day === "sat" || day === "sun"
          ? pricing.weekendUplifts?.[room.id]?.[season.id]
          : undefined;
      const roomNightTariff =
        isAmount(base) && nonnegative(multiplier) && uplift !== null
          ? Math.round(base * multiplier) + (uplift ?? 0)
          : undefined;
      const roomNightValue =
        pricing.netRoomNightValues?.[room.id]?.[meal.id]?.[season.id];
      const detail = {
        date,
        season: season.name,
        stayRoom: {
          index: index + 1,
          roomType: room.name,
          mealPlan: meal.id,
          occupancy: single === undefined ? undefined : allocation.adults === 1 ? "Single occupancy" as const : "Base occupancy" as const,
        },
        roomNightTariff,
        roomNightValue: roomNightValue ?? undefined,
      };
      quote.add(label, 1, "room-night", roomNightTariff, {
        ...detail,
        taxScope: "room",
        travellerIds: allocation.travellerIds && Object.values(allocation.travellerIds).flat(),
        basis:
          "Room " +
          (index + 1) +
          " · " +
          season.name +
          (multiplier !== 1 ? " · weekday × " + multiplier : "") +
          (uplift ? " · weekend uplift " + uplift : ""),
        missing: !isAmount(base)
          ? "No " +
            season.name +
            " price for " +
            label +
            " on " +
            dateLabel(date) +
            "."
          : "Confirm the weekday or weekend price for " +
            label +
            " on " +
            dateLabel(date) +
            ".",
      });
      const candidates = pricing.guestRules.filter(
        (rule) =>
          (!rule.roomTypeId || rule.roomTypeId === room.id) &&
          (!rule.mealPlanId || rule.mealPlanId === meal.id) &&
          (!rule.seasonId || rule.seasonId === season.id),
      );
      const picks = new Map<GuestRule, { quantity: number; ages: Set<number>; ids: string[] }>();
      function addGuest(
        category: GuestRule["category"],
        age: number | null,
        bed: GuestBed,
        quantity: number,
        ids: string[] = [],
      ) {
        if (!quantity) return;
        const matching = candidates
          .filter(
            (rule) =>
              rule.category === category &&
              matchesBed(rule, bed) &&
              (category === "adult" ||
                (age !== null &&
                  age >= (rule.minAge ?? 0) &&
                  age <= (rule.maxAge ?? 100))),
          )
          .sort(
            (a, b) =>
              scoreRule(b) - scoreRule(a) ||
              Number(b.bed === bed) - Number(a.bed === bed),
          );
        const [first, next] = matching;
        if (
          !first ||
          (next &&
            scoreRule(first) === scoreRule(next) &&
            (first.bed === bed) === (next.bed === bed))
        ) {
          quote.blockers.push(
            "Confirm the " +
              category +
              (age === null ? "" : " age " + age) +
              " · " +
              bed +
              " rate for room " +
              (index + 1) +
              " on " +
              dateLabel(date) +
              ".",
          );
          return;
        }
        const pick = picks.get(first) ?? { quantity: 0, ages: new Set<number>(), ids: [] };
        pick.quantity += quantity;
        pick.ids.push(...ids);
        if (age !== null && category === "child") pick.ages.add(age);
        picks.set(first, pick);
      }
      addGuest("adult", null, "extra-bed", extraAdults, allocation.travellerIds?.adult);
      allocation.children.forEach((child, childIndex) =>
        addGuest("child", child.age, child.bed, 1, allocation.travellerIds?.child.slice(childIndex, childIndex + 1)),
      );
      addGuest("infant", 0, "no-bed", allocation.infants, allocation.travellerIds?.infant);
      for (const [rule, { quantity, ages, ids }] of picks) {
        if (rule.maxPerRoom !== undefined && quantity > rule.maxPerRoom) {
          quote.blockers.push(
            "The " +
              rule.category +
              " guest limit is exceeded in room " +
              (index + 1) +
              ".",
          );
        }
        const guest = rule.category === "adult" ? "Extra adult" : rule.category === "infant" ? "Infant" : "Child";
        const ageLabel = ages.size ? ` (${[...ages].sort((a, b) => a - b).join(", ")})` : "";
        const bedLabel = { "extra-bed": "extra bed", "existing-bed": "existing bed", "no-bed": "without bed", cot: "cot" }[rule.bed];
        quote.add(
          guest + ageLabel + " · " + bedLabel,
          quantity,
          "guest-night",
          rule.amount,
          {
            ...detail,
            taxScope: "guest",
            category: rule.category,
            guestBed: rule.bed,
            travellerIds: ids.length ? ids : undefined,
            basis: "Room " + (index + 1),
            missing:
              "Missing " +
              guest.toLowerCase() +
              " price for " +
              label +
              " on " +
              dateLabel(date) +
              ".",
          },
        );
      }
    }
  }
  addSupplements(quote, card, request, dates);
  return result();
}

function addSupplements(
  quote: QuoteContext,
  card: RateCardFor<"stay">,
  request: StayRequest,
  dates: string[],
) {
  const { supplements } = card.pricing;
  for (const id of Object.keys(request.extras ?? {})) {
    if (!supplements.some((row) => row.id === id))
      quote.blockers.push("Unknown stay extra " + id + ".");
  }
  for (const row of supplements) {
    const selected = request.extras?.[row.id];
    if (!row.required && selected === undefined) continue;
    if (
      row.ranges &&
      (!row.ranges.length || row.ranges.some((range) => !validRange(range)))
    ) {
      quote.blockers.push("Confirm the applicable dates for " + row.name + ".");
      continue;
    }
    const matching = dates.filter(
      (date) =>
        !row.ranges || row.ranges.some((range) => containsDate(range, date)),
    );
    if (!matching.length) {
      if (selected !== undefined)
        quote.blockers.push(row.name + " is unavailable for these dates.");
      continue;
    }
    if (selected !== undefined && !positiveInt(selected)) {
      quote.blockers.push("Enter a valid quantity for " + row.name + ".");
      continue;
    }
    if (row.onRequest && !request.confirmedExtras?.includes(row.id))
      quote.onRequest(row.name + " needs supplier confirmation.");
    const units = {
      adult: request.party.adults,
      guest: partySize(request.party),
      room: request.rooms,
      night: 1,
      "room-night": request.rooms,
      stay: 1,
      vehicle: 1,
      item: 1,
    };
    const perDate =
      row.cadence === "nightly" ||
      row.unit === "night" ||
      row.unit === "room-night";
    for (const date of perDate ? matching : matching.slice(0, 1)) {
      quote.add(
        row.name,
        units[row.unit] * (row.required ? 1 : (selected ?? 1)),
        row.unit,
        row.amount,
        {
          date,
          season: resolvePeriod(card.pricing.seasons, date)?.name,
          taxScope: "supplement",
          tax: row.tax,
          basis: row.required
            ? "Mandatory stay supplement"
            : "Selected stay extra",
        },
      );
    }
  }
}
