/**
 * V4 · G stay requirement and candidate offers.
 *
 * Family ≠ room ≠ booking. A traveller holds only facts (label, type, age, family). Who sleeps in
 * which room, and on which bed, belongs to a `RequestedRoom` on the `StayRequirement`.
 * A hotel's counter-proposal is stored separately as `CandidateOffer.alternative` and never
 * overwrites the requirement.
 */
import type { MealPlanCode, OccupancyBasis, TaxHandling } from "./rate-card-types";

export type TravellerCategory = "adult" | "child" | "infant";

/** Where a guest sleeps. "own" is a regular bed inside the included occupancy. */
export type OccupantBed = "own" | "extra-bed" | "cnb" | "shares";

export interface RoomOccupant {
  travellerId?: string;
  /** Label for display only, e.g. "Child, 6". */
  label?: string;
  category: TravellerCategory;
  /** Age on the stay dates. Required for children and infants; optional for adults. */
  age?: number;
  bed: OccupantBed;
}

export type SpecialRequestKind =
  | "nearby"
  | "adjoining"
  | "connecting"
  | "bed-config"
  | "floor"
  | "accessibility"
  | "other";

/** (C) Availability and special requests: always need hotel confirmation, never priced. */
export interface SpecialRequest {
  id?: string;
  kind: SpecialRequestKind;
  roomIds: string[];
  note: string;
  status: "requested" | "confirmed" | "unable";
}

export interface RequestedRoom {
  id: string;
  familyId?: string;
  label: string;
  occupants: RoomOccupant[];
  specialRequests?: SpecialRequest[];
}

export interface StayRequirement {
  /** City or region, matched against the hotel's city and region. */
  destination: string;
  /** ISO dates; `checkOut` is the departure morning, so nights = checkOut − checkIn. */
  checkIn: string;
  checkOut: string;
  /** A meal plan code. Unknown codes match no hotel. */
  mealPlan: MealPlanCode | (string & {});
  rooms: RequestedRoom[];
  /** True when every room must come from one hotel. */
  sameHotel: boolean;
  specialRequests: SpecialRequest[];
}

export type MatchClass = "full" | "potential" | "none";

/** One priced (or unpriced) line for one night. `amount: null` is a part we could not resolve. */
export interface RateLine {
  night: string;
  seasonId?: string;
  seasonName?: string;
  kind: "base" | "supplement" | "special" | "tax";
  label: string;
  /** Index into `RequestedRoom.occupants` for per-guest lines. */
  occupantIndex?: number;
  amount: number | null;
  note?: string;
}

/** The outcome of one requested room in one room type. */
export interface RoomResolution {
  roomTypeId: string;
  roomTypeName: string;
  basis: OccupancyBasis;
  match: MatchClass;
  lines: RateLine[];
  /** Sum of resolved lines; an estimate when `unresolved` is not empty. */
  total?: number;
  blockers: string[];
  needsConfirmation: string[];
  warnings: string[];
  /** Parts with no resolvable price, so `total` excludes them. */
  unresolved: string[];
}

export interface RoomAssignment {
  requestedRoomId: string;
  /** The picked room type: cheapest full, else cheapest potential. Absent when nothing fits. */
  roomTypeId?: string;
  resolution?: RoomResolution;
  /** Other eligible room types for this room, cheapest first, so staff can switch. */
  alternatives: RoomResolution[];
  /** Room types a known rule rules out, with reasons. */
  ineligible: RoomResolution[];
}

export interface SpecialRequestStatus {
  request: SpecialRequest;
  status: SpecialRequest["status"];
  note: string;
}

/** A hotel's proposed alternative, kept beside the requirement and never merged into it. */
export interface HotelAlternative {
  note: string;
  roomChanges: Array<{ requestedRoomId: string; roomTypeId?: string; note: string }>;
  proposedAt?: string;
}

export interface CandidateOffer {
  hotel: {
    cardId: string;
    hotelId: string;
    name: string;
    city: string;
    vendorId: string;
    vendorName: string;
    source: string;
  };
  mealPlan: string;
  currency: "INR";
  nights: number;
  /** Nights grouped by the season that prices them. */
  seasonNights: Array<{ seasonId: string; seasonName: string; nights: string[] }>;
  roomAssignments: RoomAssignment[];
  match: MatchClass;
  /** Total for the stay; absent when the offer is "none". */
  total?: number;
  perNight?: number;
  /** True when some part could not be priced, so `total` leaves it out. */
  totalIsEstimate: boolean;
  tax: TaxHandling;
  warnings: string[];
  blockers: string[];
  needsConfirmation: string[];
  specialRequestStatus: SpecialRequestStatus[];
  /** Rooms this hotel cannot place (only when `sameHotel` is false). */
  uncoveredRoomIds: string[];
  alternative?: HotelAlternative;
}

/** Staff override: requested room id -> room type id for one hotel. */
export type RoomTypeChoice = Record<string, string>;

export interface FindStaysOptions {
  /** Per card id, the room type staff picked for each requested room. */
  choices?: Record<string, RoomTypeChoice>;
  /** Include hotels that match the destination but fail (match "none"). Default true. */
  includeNone?: boolean;
}

/** The stay frozen on an accepted proposal. Later rate-card edits never change it. */
export interface FrozenStay {
  readonly frozenAt: string;
  readonly cardId: string;
  readonly cardRevision: number;
  readonly source: string;
  readonly hotel: CandidateOffer["hotel"];
  readonly requirement: StayRequirement;
  readonly mealPlan: string;
  readonly rooms: ReadonlyArray<{
    readonly requestedRoomId: string;
    readonly roomTypeId: string;
    readonly roomTypeName: string;
    readonly lines: readonly RateLine[];
    readonly total?: number;
  }>;
  readonly total?: number;
  readonly totalIsEstimate: boolean;
  readonly tax: TaxHandling;
}
