import { dateLabel, resolvePeriod, weekday } from "../dates";
import type { GuestBed, GuestRule, MealPlan, RateCardFor, RoomType } from "../types";
import {
  chargeLabels,
  roomNightCharges,
  type OccupancyRates,
  type RoomGuest,
} from "../../proposal/v4e/occupancy";
import { isAmount, nonnegative, type QuoteContext } from "./shared";
import type { StayGuestRoom, StayRequest } from "./types";

type StayPricing = RateCardFor<"stay">["pricing"];

function guestsOf(room: StayGuestRoom, index: number): RoomGuest[] {
  const ids = room.travellerIds;
  const id = (kind: string, n: number) => `room-${index + 1}-${kind}-${n + 1}`;
  return [
    ...Array.from({ length: room.adults }, (_, n): RoomGuest => ({
      id: ids?.adult[n] ?? id("adult", n), category: "Adult", age: room.adultAges?.[n],
      extraBed: ids?.adult[n] != null && room.beds?.[ids.adult[n]] === "extra-bed",
    })),
    ...room.children.map((child, n): RoomGuest => ({
      id: ids?.child[n] ?? id("child", n), category: "Child", age: child.age,
      bed: child.bed === "extra-bed" ? "With bed" : "Without bed",
      extraBed: ids?.child[n] != null && room.beds?.[ids.child[n]] === "extra-bed",
    })),
    ...Array.from({ length: room.infants }, (_, n): RoomGuest => ({
      id: ids?.infant[n] ?? id("infant", n), category: "Infant", age: 0,
    })),
  ];
}

const specificity = (rule: GuestRule) =>
  Number(Boolean(rule.roomTypeId)) + Number(Boolean(rule.mealPlanId)) + Number(Boolean(rule.seasonId));

function guestRate(rules: GuestRule[], category: GuestRule["category"], beds: GuestBed[], age?: number | null) {
  const matching = rules
    .filter((rule) => rule.category === category && beds.includes(rule.bed))
    .sort((a, b) => specificity(b) - specificity(a) || beds.indexOf(a.bed) - beds.indexOf(b.bed));
  // Age bands decide who is a child, so a rule's own age range only chooses between matching child rules.
  const fits = typeof age === "number"
    ? matching.find((rule) => age >= (rule.minAge ?? 0) && age <= (rule.maxAge ?? 100))
    : undefined;
  return (fits ?? matching[0])?.amount;
}

/** One night's occupancy rates for a room type and meal plan, from the card's season prices. */
export function stayNightRates(pricing: StayPricing, room: RoomType, meal: MealPlan, date: string): {
  rates: OccupancyRates;
  season?: string;
} {
  const season = resolvePeriod(pricing.seasons, date);
  if (!season) return { rates: { roomRate: null } };
  const day = weekday(date);
  const multiplier = pricing.weekdayMultipliers?.[day] ?? 1;
  const uplift = day === "sat" || day === "sun" ? pricing.weekendUplifts?.[room.id]?.[season.id] : undefined;
  const adjust = (value: number | null | undefined) =>
    isAmount(value ?? undefined) && nonnegative(multiplier) && uplift !== null
      ? Math.round(value! * multiplier) + (uplift ?? 0)
      : value === undefined ? undefined : null;
  const rules = pricing.guestRules.filter((rule) =>
    (!rule.roomTypeId || rule.roomTypeId === room.id) &&
    (!rule.mealPlanId || rule.mealPlanId === meal.id) &&
    (!rule.seasonId || rule.seasonId === season.id));
  const infant = guestRate(rules, "infant", ["cot", "no-bed", "existing-bed"]);
  return {
    season: season.name,
    rates: {
      roomRate: adjust(pricing.prices[room.id]?.[meal.id]?.[season.id]) ?? null,
      singleRate: adjust(pricing.singleOccupancyPrices?.[room.id]?.[meal.id]?.[season.id]),
      extraAdult: guestRate(rules, "adult", ["extra-bed", "existing-bed", "no-bed"]) ?? null,
      infant: infant === undefined ? 0 : infant,
      baseAdults: room.baseOccupancy,
      ...pricing.ageBands,
    },
  };
}

/**
 * V4 · E: prices each room per night with the occupancy rules in `proposal/v4e/occupancy.ts`.
 * Adds no occupancy limits; the caller has already validated dates and seasons.
 */
export function quoteBandedRooms(quote: QuoteContext, card: RateCardFor<"stay">, request: StayRequest, dates: string[]) {
  const { pricing } = card;
  const rooms = request.roomAllocations ?? [];
  if (!rooms.length) {
    quote.blockers.push("Add a room to this stay.");
    return;
  }
  rooms.forEach((allocation, index) => {
    const room = pricing.roomTypes.find(({ id }) => id === (allocation.roomTypeId ?? request.roomTypeId));
    const meal = pricing.mealPlans.find(({ id }) => id === (allocation.mealPlanId ?? request.mealPlanId));
    if (!room || !meal) {
      quote.blockers.push(`Choose a room type and meal plan offered by the card for room ${index + 1}.`);
      return;
    }
    const guests = guestsOf(allocation, index);
    if (!guests.length) {
      quote.blockers.push(`Add guests to room ${index + 1}.`);
      return;
    }
    for (const date of dates) {
      const { rates, season } = stayNightRates(pricing, room, meal, date);
      if (!season) {
        quote.blockers.push("No season covers " + dateLabel(date) + ".");
        continue;
      }
      // Child rates depend on each child's age and bed, so look them up per child.
      const seasonId = resolvePeriod(pricing.seasons, date)?.id;
      const rules = pricing.guestRules.filter((rule) =>
        (!rule.roomTypeId || rule.roomTypeId === room.id) &&
        (!rule.mealPlanId || rule.mealPlanId === meal.id) &&
        (!rule.seasonId || rule.seasonId === seasonId));
      const label = room.name + " · " + meal.id;
      const charges = roomNightCharges(rates, guests).map((charge) => {
        if (charge.kind === "infant" && allocation.beds?.[charge.travellerIds[0]] === "shares") {
          const sharingRate = guestRate(rules, "infant", ["no-bed", "existing-bed"]);
          const amount = sharingRate === undefined ? 0 : sharingRate;
          return { ...charge, unitAmount: amount, amount };
        }
        if (charge.kind !== "child-with-bed" && charge.kind !== "child-without-bed") return charge;
        const child = guests.find(({ id }) => id === charge.travellerIds[0]);
        const beds: GuestBed[] = charge.kind === "child-with-bed" ? ["extra-bed"] : ["no-bed", "existing-bed"];
        const amount = guestRate(rules, "child", beds, child?.age) ?? null;
        return { ...charge, unitAmount: amount, amount };
      });
      const single = charges.some(({ kind }) => kind === "single");
      const stayRoom = {
        index: index + 1, roomType: room.name, mealPlan: meal.id,
        occupancy: single ? "Single occupancy" as const : "Base occupancy" as const,
      };
      for (const charge of charges) {
        const roomLine = charge.kind === "room" || charge.kind === "single";
        const child = guests.find(({ id }) => id === charge.travellerIds[0]);
        const age = !roomLine && child?.category !== "Adult" && typeof child?.age === "number" && charge.kind !== "infant"
          ? ` (${child.age})` : "";
        quote.add(
          roomLine ? label : chargeLabels[charge.kind] + age,
          1,
          roomLine ? "room-night" : "guest-night",
          charge.unitAmount,
          {
            date,
            season,
            stayRoom,
            taxScope: roomLine ? "room" : "guest",
            category: charge.kind === "extra-adult" ? "adult" : charge.kind === "infant" ? "infant" : roomLine ? undefined : "child",
            guestBed: charge.kind === "child-with-bed" || charge.kind === "extra-adult" ? "extra-bed"
              : charge.kind === "infant" ? allocation.beds?.[charge.travellerIds[0]] === "shares" ? "existing-bed" : "cot"
                : roomLine ? undefined : "no-bed",
            travellerIds: charge.travellerIds,
            roomNightTariff: roomLine && charge.unitAmount !== null ? charge.unitAmount : undefined,
            basis: `Room ${index + 1} · ${season}${single ? " · single occupancy" : ""}`,
            missing: `No ${season} ${chargeLabels[charge.kind].toLowerCase()} price for ${label} on ${dateLabel(date)}.`,
          },
        );
      }
    }
  });
}
