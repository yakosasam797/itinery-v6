export type SupplyKind = "stay" | "transport" | "activity" | "visa";
/** Whole major units of the card currency. An explicit zero is a known price. */
export type Money = number;
export type Amount = Money | null;
export type Currency = string;

export interface DateRange {
  from: string;
  to: string;
}
export interface DatedAvailability extends DateRange {
  id: string;
  treatment: "closed" | "on-request";
  reason: string;
}

export interface Vendor {
  id: string;
  name: string;
  code: string;
  city: string;
  country: string;
  regionsServed: string[];
  contactName: string;
  phone: string;
  email: string;
  gstin?: string;
  categories: string[];
  roles: SupplyKind[];
}

export interface VendorSupplier {
  id: string;
  vendorId: string;
  supplierId: string;
}

export interface RoomType {
  id: string;
  name: string;
  baseOccupancy: number;
  maxOccupancy: number;
  maxExtraBeds: number;
  maxAdults?: number;
  maxChildren?: number;
}

export interface MealPlan {
  id: string;
  name: string;
}
export interface Vehicle {
  id: string;
  name: string;
  seats: number;
  bags: number;
  airConditioned: boolean;
  model?: string;
}

export type AgeCategory = "adult" | "child" | "infant";
export type Processing = "standard" | "express";
export interface VisaProduct {
  id: string;
  name: string;
  destination: string;
  visaType: string;
  entry: "single" | "double" | "multiple";
  stayDays: number;
  validityDays?: number;
  processing: Processing;
  processingDays?: number;
  nationalities?: string[];
  applicationCountries?: string[];
}

export interface ActivityOption {
  id: string;
  name: string;
  durationMinutes?: number;
  minParticipants: number;
  maxParticipants: number;
}

interface SupplierBase {
  id: string;
  name: string;
  location: string;
  city: string;
  country: string;
  description: string;
  inventoryItemIds: string[];
}
export type Supplier =
  | (SupplierBase & {
      kind: "stay";
      starRating?: number;
      roomTypes: RoomType[];
      mealPlans: MealPlan[];
    })
  | (SupplierBase & { kind: "transport"; vehicles: Vehicle[] })
  | (SupplierBase & { kind: "activity"; options: ActivityOption[] })
  | (SupplierBase & {
      kind: "visa";
      destination: string;
      products: VisaProduct[];
      documentChecklist: string[];
    });
export type SupplierFor<K extends SupplyKind> = Extract<Supplier, { kind: K }>;

export type VisaFeeRole =
  "government" | "centre" | "service" | "biometrics" | "other";
export type TaxScope =
  | VisaFeeRole
  | "room"
  | "guest"
  | "supplement"
  | "fare"
  | "charge"
  | "activity"
  | "extra";
export type TaxTreatment =
  | { mode: "exempt" }
  | { mode: "inclusive" | "exclusive"; ratePercent?: number };
export type TaxConfig = {
  scopes?: Partial<Record<TaxScope, TaxTreatment>>;
} & TaxTreatment;

export interface Season {
  id: string;
  name: string;
  ranges: DateRange[];
}

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export type GuestBed = "extra-bed" | "no-bed" | "existing-bed" | "cot";
export interface GuestRule {
  id: string;
  category: AgeCategory;
  minAge?: number;
  maxAge?: number;
  bed: GuestBed;
  roomTypeId?: string;
  mealPlanId?: string;
  seasonId?: string;
  amount: Amount;
  maxPerRoom?: number;
}

export interface StaySupplement {
  id: string;
  name: string;
  amount: Amount;
  unit:
    | "adult"
    | "guest"
    | "room"
    | "night"
    | "room-night"
    | "stay"
    | "vehicle"
    | "item";
  cadence?: "once" | "nightly";
  required: boolean;
  /** An empty list explicitly represents a dated charge awaiting scope confirmation. */
  ranges?: DateRange[];
  onRequest?: boolean;
  tax?: TaxTreatment;
}

export interface StayPricing {
  kind: "stay";
  roomTypes: RoomType[];
  mealPlans: MealPlan[];
  seasons: Season[];
  /** Indexed by room type, meal plan, then season ID. An omitted cell is unknown. */
  prices: Record<string, Record<string, Record<string, Amount>>>;
  singleOccupancyPrices?: StayPricing["prices"];
  /** Optional supplier-confirmed net tariff used solely to resolve inclusive GST. */
  netRoomNightValues?: StayPricing["prices"];
  weekdayMultipliers?: Partial<Record<Weekday, number>>;
  /** Indexed by room type, then season ID. Omitted uplift means none, null means unknown. */
  weekendUplifts?: Record<string, Record<string, Amount>>;
  guestRules: GuestRule[];
  /** V4 · E age bands for occupancy pricing. Defaults: child from 2, adult from 12. */
  ageBands?: { childFromAge?: number; adultFromAge?: number };
  minimumNights: Array<DateRange & { nights: number }>;
  availability?: DatedAvailability[];
  supplements: StaySupplement[];
}

export type ExcessRule = "both" | "higher" | "km-only" | "hour-only";
export interface ExcessRates {
  extraKm: Amount;
  extraHour: Amount;
}
export interface FixedRoute {
  id: string;
  from: string;
  to: string;
  prices: Record<string, Amount>;
}
export interface LocalPackage {
  id: string;
  name: string;
  hours: number;
  km: number;
  prices: Record<string, Amount>;
}
export interface TransportCharge {
  id: string;
  name: string;
  unit: "hire" | "vehicle" | "day" | "night" | "hour" | "km";
  treatment: "included" | "fixed" | "actual" | "not-applicable" | "unconfirmed";
  amount: Amount;
  paidBy: "agency" | "customer";
  collectedBy?: "supplier" | "driver" | "third-party";
  routeIds?: string[];
  vehicleIds?: string[];
  trigger?:
    | { kind: "night-pickup"; from: string; to: string }
    | { kind: "waiting-over"; minutes: number; incrementMinutes: number }
    | { kind: "distance-over"; km: number };
  tax?: TaxTreatment;
}

interface TransportBase {
  kind: "transport";
  vehicles: Vehicle[];
  charges: TransportCharge[];
  requiredChargeNames?: string[];
  availability?: DatedAvailability[];
  coverageAreas?: string[];
  roundKmUp?: boolean;
  billableDayMethod?: "calendar" | "24-hour";
  /** Pickup and dropoff clocks are local to the supplier's operating timezone. */
  timezone?: string;
}
export type TransportPricing = TransportBase &
  (
    | { method: "fixed-transfer"; routes: FixedRoute[] }
    | {
        method: "local-package";
        packages: LocalPackage[];
        excessRates: Record<string, ExcessRates>;
        excessRule: ExcessRule;
      }
    | {
        method: "outstation-km";
        rates: Record<
          string,
          {
            ratePerKm: Amount;
            minKmPerDay: number | null;
            driverPerDay: Amount;
          }
        >;
        minimumRule: "pooled" | "daily" | "none";
        positioningTreatment?: "within-minimum" | "after-minimum";
        garageKm: number;
        emptyReturnKm: number;
      }
    | {
        method: "daily-hire";
        rates: Record<
          string,
          {
            pricePerDay: Amount;
            includedKmPerDay: number | null;
            includedHoursPerDay: number | null;
          }
        >;
        excessRates: Record<string, ExcessRates>;
        excessRule: ExcessRule;
        carryUnusedKm: boolean;
        carryUnusedHours: boolean;
        /** Package covers the planned itinerary duty when measured usage is not supplied. */
        plannedUsageIncluded?: boolean;
        weekdayMultipliers?: Partial<Record<Weekday, number>>;
      }
  );
export type TransportMethod = TransportPricing["method"];

export type ActivityRate = (
  | {
      method: "person";
      category: AgeCategory | "all";
      minAge?: number;
      maxAge?: number;
      minGroup?: number;
      maxGroup?: number;
    }
  | { method: "group"; minGroup: number; maxGroup: number }
  | {
      method: "unit";
      unit: string;
      basis: "session" | "hour" | "day";
      capacityPerUnit?: number;
    }
) & { id: string; amount: Amount; onRequest?: boolean };

export interface ActivityExtra {
  id: string;
  name: string;
  amount: Amount;
  unit: "person" | "group" | "unit";
  required?: boolean;
  onRequest?: boolean;
  tax?: TaxTreatment;
}

export interface ActivityPricing {
  kind: "activity";
  options: Array<
    ActivityOption & {
      rates: ActivityRate[];
      minCharge?: Amount;
      extras?: ActivityExtra[];
    }
  >;
  availability?: DatedAvailability[];
}

export interface VisaFee {
  id: string;
  name: string;
  role: VisaFeeRole;
  unit: "applicant" | "case";
  amount: Amount | Partial<Record<AgeCategory | "all", Amount>>;
  tax?: TaxTreatment;
  onRequest?: boolean;
}

export interface VisaPricing {
  kind: "visa";
  products: Array<
    VisaProduct & {
      periods: Array<Season & { fees: VisaFee[]; expressSupplement?: VisaFee }>;
    }
  >;
  availability?: DatedAvailability[];
}

interface CardBase {
  id: string;
  code: string;
  vendorId: string;
  supplierId: string;
  name: string;
  currency: Currency;
  validFrom: string;
  validTo: string;
  yearLabel: string;
  tax: TaxConfig;
  markupPercent: number;
  notes: string;
  source: { reference: string; confirmed: boolean; illustrative?: boolean };
  draft?: boolean;
  clonedFrom?: Readonly<{ cardId: string; revision: number }>;
}
export type Pricing =
  StayPricing | TransportPricing | ActivityPricing | VisaPricing;
export type RateCardSnapshot = {
  [K in SupplyKind]: CardBase & {
    kind: K;
    pricing: Extract<Pricing, { kind: K }>;
  };
}[SupplyKind];
export interface RateHistoryEntry {
  readonly revision: number;
  readonly who: string;
  readonly when: string;
  readonly summary: string;
  readonly changedFields: readonly string[];
  readonly previousSnapshot: Readonly<RateCardSnapshot> | null;
}
export type RateCard = RateCardSnapshot & {
  revision: number;
  history: readonly RateHistoryEntry[];
};
export type RateCardFor<K extends SupplyKind> = Extract<RateCard, { kind: K }>;
export type CardDateStatus = "Upcoming" | "Active" | "Expired";

export interface SupplyData {
  vendors: Vendor[];
  suppliers: Supplier[];
  links: VendorSupplier[];
  rateCards: RateCard[];
}
