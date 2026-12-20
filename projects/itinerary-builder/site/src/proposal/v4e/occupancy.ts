/**
 * V4 · E room pricing by occupancy. Pure functions only: no proposal, storage or variant reads.
 *
 * Rules (designer decisions, V4 · E):
 * - The room rate covers the base adults (`baseAdults`, 2 by default).
 * - Each adult beyond the base adds `extraAdult`.
 * - A room with exactly one adult pays `singleRate` (the room rate when the card has no single rate).
 * - A child with a bed adds `childWithBed`; a child without a bed adds `childWithoutBed`.
 * - Infants are free and never count toward occupancy, unless the card has an `infant` or `cot` charge.
 * - Age bands decide who prices as what: infant under 2, child 2–11, adult 12+. A card may override them.
 *   A traveller saved as a child who is 12 or older prices as an adult.
 * - A room without adults pays the room rate for its first base guests (children with a bed first);
 *   anyone beyond that pays their child rate.
 * - There are no occupancy limits: staff decide how many people share a room.
 */

/** Whole currency units. `null` means the card has no price for this charge. */
export type RateAmount = number | null;

export interface AgeBands {
  /** Youngest age that prices as a child. Younger travellers are infants. Default 2. */
  childFromAge?: number;
  /** Youngest age that prices as an adult. Default 12. */
  adultFromAge?: number;
}

export const defaultAgeBands = { childFromAge: 2, adultFromAge: 12 } as const satisfies Required<AgeBands>;

/** One night's prices for one room type. `RateTier` already satisfies this shape. */
export interface OccupancyRates extends AgeBands {
  roomRate: RateAmount;
  singleRate?: RateAmount;
  extraAdult?: RateAmount;
  childWithBed?: RateAmount;
  childWithoutBed?: RateAmount;
  /** Infant charge per night. Absent means infants are free. */
  infant?: RateAmount;
  /** Cot charge per night, used when the card has no separate infant charge. */
  cot?: RateAmount;
  /** Adults covered by the room rate. Default 2. */
  baseAdults?: number;
}

export type PriceBand = "adult" | "child" | "infant";
export type ChildBed = "With bed" | "Without bed";

export interface RoomGuest {
  id: string;
  category: "Adult" | "Child" | "Infant";
  age?: number | null;
  /** Children only. A child without a saved choice prices without a bed. */
  bed?: ChildBed;
  /** An explicitly assigned extra bed can belong to a guest charged at the adult rate. */
  extraBed?: boolean;
}

export type ChargeKind = "room" | "single" | "extra-adult" | "child-with-bed" | "child-without-bed" | "infant";

export interface RoomCharge {
  kind: ChargeKind;
  /** Who this charge belongs to: the base guests for the room rate, otherwise one guest. */
  travellerIds: string[];
  quantity: number;
  unitAmount: RateAmount;
  amount: RateAmount;
}

export interface RoomPrice {
  /** `null` when any night is missing a price. */
  total: RateAmount;
  nights: RateAmount[];
  /** Charges for every night, in night order. */
  charges: RoomCharge[][];
}

export function ageBandsOf(rates?: AgeBands): Required<AgeBands> {
  return {
    childFromAge: rates?.childFromAge ?? defaultAgeBands.childFromAge,
    adultFromAge: rates?.adultFromAge ?? defaultAgeBands.adultFromAge,
  };
}

/** How a guest prices in a room, from their age where it is known. */
export function priceBandOf(guest: Pick<RoomGuest, "category" | "age">, bands?: AgeBands): PriceBand {
  if (guest.category === "Adult") return "adult";
  const { childFromAge, adultFromAge } = ageBandsOf(bands);
  const age = guest.age;
  if (typeof age !== "number" || !Number.isFinite(age)) return guest.category === "Infant" ? "infant" : "child";
  if (age < childFromAge) return "infant";
  return age < adultFromAge ? "child" : "adult";
}

const charge = (kind: ChargeKind, travellerIds: string[], unitAmount: RateAmount | undefined, quantity = 1): RoomCharge => {
  const unit = unitAmount === undefined ? null : unitAmount;
  return { kind, travellerIds, quantity, unitAmount: unit, amount: unit === null ? null : Math.round(unit * quantity) };
};

/** The charges for one room on one night. */
export function roomNightCharges(rates: OccupancyRates, guests: readonly RoomGuest[]): RoomCharge[] {
  const banded = guests.map((guest) => ({ guest, band: priceBandOf(guest, rates) }));
  const adults = banded.filter(({ band }) => band === "adult").map(({ guest }) => guest)
    .sort((a, b) => Number(Boolean(a.extraBed)) - Number(Boolean(b.extraBed)));
  const children = banded.filter(({ band }) => band === "child").map(({ guest }) => guest);
  const infants = banded.filter(({ band }) => band === "infant").map(({ guest }) => guest);
  const base = Math.max(1, Math.floor(rates.baseAdults ?? 2));
  const charges: RoomCharge[] = [];
  let payingChildren = children;
  if (adults.length === 1) {
    charges.push(charge("single", [adults[0].id], rates.singleRate ?? rates.roomRate));
  } else if (adults.length > 1) {
    const usingRoom = Math.min(base, Math.max(1, adults.filter(({ extraBed }) => !extraBed).length));
    const baseGuests = adults.slice(0, usingRoom);
    const extras = adults.slice(usingRoom);
    const singlePlusExtra = usingRoom === 1 && extras.every(({ extraBed }) => extraBed);
    charges.push(charge(singlePlusExtra ? "single" : "room", baseGuests.map(({ id }) => id),
      singlePlusExtra ? rates.singleRate ?? rates.roomRate : rates.roomRate));
    for (const extra of extras) charges.push(charge("extra-adult", [extra.id], rates.extraAdult));
  } else {
    // A children's room still books the room: its first base guests are covered by the room rate.
    const ordered = [...children].sort((a, b) => Number(a.bed !== "With bed") - Number(b.bed !== "With bed"));
    const covered = ordered.slice(0, base);
    payingChildren = ordered.slice(base);
    charges.push(charge("room", (covered.length ? covered : infants).map(({ id }) => id), rates.roomRate));
  }
  for (const child of payingChildren) {
    charges.push(child.bed === "With bed"
      ? charge("child-with-bed", [child.id], rates.childWithBed)
      : charge("child-without-bed", [child.id], rates.childWithoutBed));
  }
  const infantRate = rates.infant ?? rates.cot ?? 0;
  for (const infant of infants) charges.push(charge("infant", [infant.id], infantRate));
  return charges;
}

export function roomNightPrice(rates: OccupancyRates, guests: readonly RoomGuest[]): RateAmount {
  return sumAmounts(roomNightCharges(rates, guests).map(({ amount }) => amount));
}

/** A room's price over its nights, with each night's season rates. */
export function roomPrice(nightlyRates: readonly OccupancyRates[], guests: readonly RoomGuest[]): RoomPrice {
  const charges = nightlyRates.map((rates) => roomNightCharges(rates, guests));
  const nights = charges.map((night) => sumAmounts(night.map(({ amount }) => amount)));
  return { total: sumAmounts(nights), nights, charges };
}

/** What each guest owes for a room: the room rate is shared equally by the base guests it covers. */
export function guestShares(charges: readonly RoomCharge[]): Map<string, number> {
  const shares = new Map<string, number>();
  for (const { travellerIds, amount } of charges) {
    if (amount === null || !travellerIds.length) continue;
    for (const id of travellerIds) shares.set(id, (shares.get(id) ?? 0) + amount / travellerIds.length);
  }
  return shares;
}

function sumAmounts(values: readonly RateAmount[]): RateAmount {
  let total = 0;
  for (const value of values) {
    if (value === null) return null;
    total += value;
  }
  return total;
}

export const chargeLabels: Record<ChargeKind, string> = {
  room: "Room rate",
  single: "Single occupancy",
  "extra-adult": "Extra adult",
  "child-with-bed": "Child with bed",
  "child-without-bed": "Child without bed",
  infant: "Infant",
};
