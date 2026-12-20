/**
 * V4 · G standard rate-card template: one shape that real supplier rate sheets fit without loss.
 *
 * Three separate checks live in three separate places:
 *   (A) occupancy policy  -> `RoomTypeG.policy` (can this combination stay in this room type?)
 *   (B) rate card         -> `RoomTypeG.rates`, `RateCardG.supplements`, `specialSupplements`, `tax`
 *   (C) availability and special requests -> `SpecialRequest` on the stay requirement; never priced.
 *
 * Every number is transcribed exactly as the sheet prints it. Typos stay as written and carry a
 * `SupplierNote` with `needsConfirmation: true`; the resolver never invents a rule to cover a gap.
 */

/** Inclusive ISO dates (`YYYY-MM-DD`). */
export interface DateSpan {
  from: string;
  to: string;
}

/** The meal plans Indian supplier sheets use. A card offers a configurable subset. */
export type MealPlanCode = "EPAI" | "CPAI" | "MAPAI" | "APAI";
export const mealPlanNames: Record<MealPlanCode, string> = {
  EPAI: "Room only (EPAI)",
  CPAI: "Breakfast (CPAI)",
  MAPAI: "Breakfast and dinner (MAPAI)",
  APAI: "All meals (APAI)",
};

/**
 * What the base rate covers. "DOUBLE" on a sheet is an occupancy basis (two people pay the room
 * rate), not a bed: the bed layout is `BedConfiguration`.
 */
export type OccupancyBasis = "single" | "double" | "single-double" | "triple" | "4-pax" | "per-room";
export const basisLabels: Record<OccupancyBasis, string> = {
  single: "Single",
  double: "Double",
  "single-double": "Single / Double",
  triple: "Triple",
  "4-pax": "4-PAX",
  "per-room": "Per room",
};

/** Physical bed layout. Sheets rarely state it, so "unspecified" is the honest default. */
export type BedConfiguration = "double-bed" | "twin" | "three-beds" | "family" | "unspecified";

/** A known boolean policy or an explicit "the sheet does not say". */
export type Known<T> = T | "unknown";

/** (A) Occupancy policy for one room type. An omitted number means the sheet does not state it. */
export interface OccupancyPolicy {
  /** How many guests the base rate includes (Double = 2, 4-PAX = 4). */
  includedOccupancy: number;
  maxAdults?: number;
  maxChildren?: number;
  maxTotal?: number;
  minAdults?: number;
  /** Extra guests beyond the included occupancy, when the sheet states a limit. */
  maxExtraGuests?: number;
  minorsAlone: Known<"allowed" | "not-allowed">;
  extraBedAllowed: Known<boolean>;
}

/**
 * An age band as the sheet writes it. Bounds are inclusive unless marked otherwise, so
 * "below 6" is `{ maxAge: 6, maxInclusive: false }` and "above 6" is `{ minAge: 6, minInclusive: false }`.
 */
export interface AgeBand {
  minAge?: number;
  minInclusive?: boolean;
  maxAge?: number;
  maxInclusive?: boolean;
  asWritten: string;
}

/** A season is one or more date windows that share a price column. */
export interface SeasonG {
  id: string;
  name: string;
  kind: "season" | "low" | "normal" | "peak" | "special";
  windows: DateSpan[];
  asWritten: string;
}

/** Dates the card names but does not price (blackout) or names and leaves without a rate. */
export interface UnpricedSpan extends DateSpan {
  kind: "blackout" | "no-rate";
  reason: string;
}

/** One base-rate cell. `amount` is the column we buy at; other columns are kept for reference. */
export interface RateCell {
  amount: number;
  rack?: number;
  nonCommissionable?: number;
  /** Set when the printed value looks wrong. The amount stays as written. */
  flag?: string;
}

/** Room type × meal plan × season. A missing meal plan or season means the sheet gives no rate. */
export type BaseRates = Partial<Record<MealPlanCode, Record<string, RateCell>>>;

export interface RoomTypeG {
  id: string;
  /** Free text as the sheet names it. */
  name: string;
  /** e.g. "23 rooms" from "PREMIUM ROOM ( 23 )". A note, never live inventory. */
  inventoryNote?: string;
  basis: OccupancyBasis;
  bedConfiguration: BedConfiguration;
  policy: OccupancyPolicy;
  rates: BaseRates;
  /** Room-type-specific supplier notes, e.g. a basis inferred from the room name. */
  notes?: SupplierNote[];
}

export type SupplementKind =
  | "extra-adult"
  | "extra-child"
  | "extra-bed"
  | "extra-mattress"
  | "extra-pax"
  | "cnb"
  | "complimentary-child";

/** Which bed a supplement provides. "unspecified" when the sheet prices a person but names no bed. */
export type SupplementBed = "extra-bed" | "extra-mattress" | "no-bed" | "unspecified";

/** One amount for a scope. Omitted scope fields match everything; `"n/a"` is an explicit refusal. */
export interface SupplementAmount {
  roomTypeIds?: string[];
  mealPlans?: MealPlanCode[];
  seasonIds?: string[];
  amount: number | "n/a";
}

/** A per-person, per-night charge for a guest beyond the included occupancy. */
export interface OccupantSupplement {
  id: string;
  kind: SupplementKind;
  /** The column or line exactly as printed, e.g. "EXTRA MATTRESS 12 YRS+". */
  label: string;
  ageBand?: AgeBand;
  /** "children" when the sheet says "children"/"child"; adults by traveller type never match it. */
  appliesTo: "any" | "children";
  bed: SupplementBed;
  amounts: SupplementAmount[];
  /** e.g. "01 child below 6 years" -> 1. */
  maxCount?: number;
  /** Whether `maxCount` is per room, per booking or not stated. */
  maxCountScope?: "room" | "booking" | "not-stated";
  note?: string;
}

/** Festive or peak add-ons (Christmas, New Year, Diwali). Dates may be unstated on the sheet. */
export interface SpecialSupplement {
  id: string;
  name: string;
  asWritten: string;
  /** "not-stated" when the sheet names an event but no dates. */
  dates: DateSpan[] | "not-stated";
  charges: Array<{ per: "room" | "adult" | "child"; amount: number }>;
}

export type TaxHandling =
  | { mode: "not-stated"; note?: string }
  | { mode: "net"; note?: string }
  | { mode: "gst-extra"; ratePercent?: number; note?: string }
  | { mode: "gst-inclusive"; ratePercent?: number; confirmed: boolean; note?: string }
  | { mode: "rack-plus-gst"; ratePercent?: number; note?: string }
  | { mode: "commissionable"; commissionPercent?: number; note?: string };

/** A price column on the sheet and how tax applies to it. */
export interface PriceColumn {
  asWritten: string;
  tax: TaxHandling;
}

export interface SupplierNote {
  id: string;
  kind: "typo" | "ambiguity" | "manual-confirmation" | "stale" | "info";
  text: string;
  needsConfirmation: boolean;
  /** Narrows the note to a cell, so the resolver raises it only when that cell is used. */
  scope?: { roomTypeId?: string; mealPlan?: MealPlanCode; seasonId?: string };
}

/** Priced à-la-carte items (meals, decorations). Kept for staff; never part of a room rate. */
export interface ExtraItem {
  name: string;
  amount: number;
  asWritten: string;
}

/** The V4 · G standard rate card. */
export interface RateCardG {
  id: string;
  template: "g-1";
  revision: number;
  hotel: {
    id: string;
    name: string;
    city: string;
    region: string;
    country: string;
    address?: string;
  };
  vendor: {
    id: string;
    name: string;
    code: string;
    phone?: string;
    email?: string;
    address?: string;
  };
  source: {
    /** The supplier PDF file name. */
    file: string;
    title: string;
    confirmed: boolean;
  };
  currency: "INR";
  validity: DateSpan & { asWritten: string };
  seasons: SeasonG[];
  unpriced: UnpricedSpan[];
  mealPlans: MealPlanCode[];
  /** Pricing band for this card only: a guest this age or older prices as an adult. */
  adultFromAge?: number;
  roomTypes: RoomTypeG[];
  supplements: OccupantSupplement[];
  specialSupplements: SpecialSupplement[];
  /** The column `RateCell.amount` holds, plus the reference columns when the sheet prints them. */
  priceColumns: {
    priced: PriceColumn;
    rack?: PriceColumn;
    nonCommissionable?: PriceColumn;
  };
  inclusions: string[];
  paymentTerms: string[];
  cancellationPolicy: string[];
  checkIn?: string;
  checkOut?: string;
  extras: ExtraItem[];
  notes: SupplierNote[];
  /** Free-text rules that always need the hotel's confirmation. */
  manualConfirmation: string[];
}
