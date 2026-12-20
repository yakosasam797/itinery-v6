import type {
  ActivityRate,
  AgeCategory,
  Amount,
  Currency,
  GuestBed,
  Processing,
  SupplyKind,
  TaxScope,
  TaxTreatment,
  TransportMethod,
} from "../types";

export interface Party {
  adults: number;
  adultAges?: number[];
  travellerIds?: Record<AgeCategory, string[]>;
  children: { age: number | null; bed?: GuestBed }[];
  infants: number;
}

export interface StayGuestRoom extends Party {
  id?: string;
  roomTypeId?: string;
  mealPlanId?: string;
  children: { age: number | null; bed: GuestBed }[];
  beds?: Record<string, StayRoomBed>;
}

interface RequestBase {
  date: string;
  currency: Currency;
  /** Validation carried from the proposal adapter into the quote. */
  inputBlockers?: readonly string[];
}

/**
 * V4 · E: one room at this property for these nights. A stay's own room plan replaces the trip's
 * default rooming, so each hotel (and each option's hotel) has its own rooms, guests and room types.
 */
export type StayRoomBed = "own" | "extra-bed" | "cnb" | "shares";

export interface StayRoomChoice {
  /** Staff-entered room name for a manual quote or a supplier without a rate card. */
  roomTypeName?: string;
  id: string;
  travellerIds: string[];
  /** A room type on this property's card. Absent means the stay's room type. */
  roomTypeId?: string;
  childBeds?: Record<string, "With bed" | "Without bed">;
  beds?: Record<string, StayRoomBed>;
}

export interface StayOptions {
  roomTypeId: string;
  mealPlanId: string;
  nights?: number;
  roomAllocations?: StayGuestRoom[];
  roomIds?: string[];
  roomTypesById?: Record<string, string>;
  /** V4 · E rooms at this property. Prices each room by occupancy and age band (see `proposal/v4e/occupancy.ts`). */
  roomPlan?: StayRoomChoice[];
  /** `bands` prices rooms with the V4 · E occupancy rules and no occupancy limits. */
  occupancy?: "bands";
  extras?: Record<string, number>;
  confirmedExtras?: string[];
}

export interface StayRequest extends RequestBase, StayOptions {
  kind: "stay";
  nights: number;
  rooms: number;
  party: Party;
}

export interface TransportOptions {
  vehicleId: string;
  method?: TransportMethod;
  vehicles?: number;
  routeId?: string;
  from?: string;
  to?: string;
  packageId?: string;
  endDate?: string;
  billableDays?: number;
  pickupTime?: string;
  dropTime?: string;
  km?: number;
  hours?: number;
  dailyUsage?: { km: number; hours?: number }[];
  bags?: number;
  guideSeats?: number;
  waitingMinutes?: number;
  /** Verified amount for the entire charge, in card currency. */
  actualCharges?: Record<string, Amount>;
}

export interface TransportRequest extends RequestBase, TransportOptions {
  kind: "transport";
  passengers: number;
}

export interface ActivityOptions {
  optionId: string;
  method?: ActivityRate["method"];
  rateId?: string;
  units?: number;
  duration?: number;
  participantIds?: string[];
  extras?: Record<string, number>;
  confirmedOptions?: string[];
}

export interface ActivityRequest extends RequestBase, ActivityOptions {
  kind: "activity";
  party: Party;
}

export interface VisaOptions {
  productId: string;
  processing?: Processing;
  nationality?: string;
  applicationCountry?: string;
  applicationDate?: string;
  expressConfirmed?: boolean;
  confirmedFees?: string[];
}

export interface VisaRequest extends RequestBase, VisaOptions {
  kind: "visa";
  party: Party;
}

export type QuoteRequest =
  StayRequest | TransportRequest | ActivityRequest | VisaRequest;
export type ProposalOptions = {
  currency?: Currency;
} & (
  | ({ kind: "stay" } & Partial<StayOptions>)
  | ({ kind: "transport" } & Partial<TransportOptions>)
  | ({ kind: "activity" } & Partial<ActivityOptions>)
  | ({ kind: "visa" } & Partial<VisaOptions>)
);
export type QuoteStatus =
  "priced" | "incomplete" | "on-request" | "unavailable";

export interface QuoteLine {
  id: string;
  label: string;
  quantity: number;
  unit: string;
  unitAmount: Amount;
  amount: Amount;
  basis: string;
  date?: string;
  season?: string;
  taxScope: TaxScope;
  tax?: TaxTreatment;
  /** Listed room tariff before separately itemised extras, in the card's tax mode. */
  roomNightTariff?: number;
  /** Explicit net room tariff if inclusive pricing needs the supplier's slab evidence. */
  roomNightValue?: number;
  stayRoom?: { index: number; roomType: string; mealPlan: string; occupancy?: "Single occupancy" | "Base occupancy" };
  role?: TaxScope;
  category?: AgeCategory | "all";
  travellerIds?: string[];
  guestBed?: GuestBed;
  paidBy?: "agency" | "customer";
  treatment?: string;
}

export interface TaxRow {
  lineId: string;
  label: string;
  mode: TaxTreatment["mode"];
  ratePercent: number | null;
  taxableAmount: Amount;
  amount: Amount;
  added: Amount;
}

export interface QuoteResult {
  kind: SupplyKind;
  currency: Currency;
  lines: QuoteLine[];
  subtotal: number;
  taxRows: TaxRow[];
  total: Amount;
  sellEstimate: Amount;
  blockers: string[];
  roomingIssues?: Array<{ message: string; suggestedRooms?: number }>;
  warnings: string[];
  status: QuoteStatus;
  pinned: { cardId: string; revision: number };
}
