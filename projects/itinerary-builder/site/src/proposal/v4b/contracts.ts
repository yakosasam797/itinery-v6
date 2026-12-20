import type { BreakdownShare, PriceBreakdown } from "../customer/price-breakdown";
import type { PlannerProposal, TravelQuery } from "../direction-model";
import type { AssignedRoom, OperationalProposal, Traveller } from "../l-types";
import type { Service, ServiceVehicle } from "../model";
import type { TransportMode } from "../route-first/transport-mode";

export interface TravelFamily {
  id: string;
  name: string;
  payerTravellerId?: string;
}

export interface PartySize {
  adults: number;
  children: number;
  infants: number;
}

export type PartyQuery = Pick<TravelQuery, "travelers"> & { children?: number; infants?: number };

export type BillingMode = "per-family" | "lead";

export interface FamilyDetails {
  families?: TravelFamily[];
  party?: PartySize;
  billing?: BillingMode;
}

export interface FamilyMembership {
  familyId?: string;
}

export interface TierMembership {
  /** Absent means the service belongs to every option. */
  tierIds?: string[];
  tierGroup?: string;
}

export interface TierDetails {
  tiers?: ProposalTier[];
  recommendedTierId?: string;
}

export interface ProposalTier {
  id: string;
  name: string;
  note?: string;
  schedule: PaymentSchedule;
}

export type DueRule =
  | { kind: "on-acceptance" }
  | { kind: "after-acceptance"; days: number }
  | { kind: "before-travel"; days: number }
  | { kind: "date"; date: string };

export interface PaymentStep {
  id: string;
  label: string;
  amount: { kind: "percent"; value: number } | { kind: "fixed"; value: number };
  due: DueRule;
}

export interface PaymentSchedule {
  steps: PaymentStep[];
  balance: { label: string; due: DueRule };
  source: "agency-default" | "edited";
}

export interface CustomerPaymentStep {
  label: string;
  /** The original rule remains available when a relative date is resolved. */
  due?: DueRule;
  dueText: string;
  dueDate?: string;
  amount: number;
  tcs: number;
  pays: number;
  percentLabel?: string;
}

export interface PaymentPayer {
  familyId: string;
  name: string;
  total: number;
  tcs: number;
}

export interface CustomerPaymentPlan {
  billing: BillingMode;
  acceptedAt?: string;
  payers: (PaymentPayer & {
    steps: CustomerPaymentStep[];
    /** Original instalments, before overdue rows are combined for display. */
    scheduledSteps?: CustomerPaymentStep[];
    pays: number;
  })[];
}

export interface PaymentIssue {
  severity: "error" | "warning";
  message: string;
  stepId?: string;
  familyId?: string;
  field?: "label" | "amount" | "due";
  code?: "percent-overflow" | "fixed-overflow" | "fixed-reduced" | "zero-balance" | "trip-started";
}

export interface PaymentPlan extends CustomerPaymentPlan {
  issues: PaymentIssue[];
}

export interface PaymentDates {
  /** Civil date or ISO timestamp. Defaults to today's date in Asia/Kolkata. */
  today?: string;
  acceptedAt?: string;
}

export interface ResolvePaymentDates extends PaymentDates {
  travelStart: string;
}

export interface CustomerFamilyView {
  id: string;
  name: string;
  people: string;
}

export interface FamilyShare extends Omit<BreakdownShare, "travellerId"> {
  familyId: string;
  travellerIds: string[];
}

export interface FamilyPriceDetails {
  families?: CustomerFamilyView[];
  familyShares?: FamilyShare[];
  tcsByFamily?: Record<string, number>;
}

/** V4 · E: one room at a stay, as the customer reads it (room type and first names, never a price). */
/** V4 · E: a room as the customer reads it. Who is in it by count only: agencies record family names, not each traveller's. */
export interface CustomerStayRoom {
  type: string;
  adults: number;
  children: number;
  /** How many of the room's children have no bed of their own. */
  withoutBed?: number;
  infants?: number;
  /** One adult alone in the room. */
  single?: boolean;
}

/** V4 · E: a family's rooms at a stay. `nights` are trip nights (night n starts on day n); absent means every night of the stay. */
export interface CustomerFamilyRooms {
  familyId: string;
  name: string;
  rooms: CustomerStayRoom[];
  nights?: number[];
}

export interface CustomerStay {
  id: string;
  anchor: string;
  title: string;
  image: string;
  location: string;
  startDay: number;
  endDay: number;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomType: string;
  mealPlan: string;
  rooms: number;
  familyRooms: {
    familyId: string; name: string; rooms: number; extraBeds: string[];
    /** V4 · E: the room type of each of this family's rooms at this hotel, in room order. */
    roomTypes?: string[];
  }[];
  /** Hotel photo for the V4 · C stay card; B shows `image`. */
  photo?: string;
  /** The service's option group when it was forked per option (V4 · D pairs options by it). */
  tierGroup?: string;
  /** V4 · E: who sleeps where, family by family. B, C and D read `familyRooms`. */
  roomsByFamily?: CustomerFamilyRooms[];
}

export interface CustomerMove {
  id: string;
  type: "Flight" | "Transfer";
  day: number;
  date: string;
  time?: string;
  title: string;
  detail: string;
  description?: string;
  participants?: string;
  /** Public transport mode and route, independent of the optional customer-facing title. */
  mode?: TransportMode;
  route?: string;
  /** Vehicle photo and facts for the V4 · C transfer card; B ignores them. */
  photo?: string;
  vehicle?: ServiceVehicle;
  /** One public photo for each identifiable vehicle model in a mixed fleet. */
  fleetPhotos?: { name: string; src: string }[];
  /** The service's option group when it was forked per option (V4 · D pairs options by it). */
  tierGroup?: string;
}

export interface CustomerTerms {
  inclusions: string;
  exclusions: string;
  terms: string;
  followsPaymentSchedule: boolean;
}

export interface CustomerTierView {
  id: string;
  name: string;
  note?: string;
  recommended: boolean;
  quote: { itinerary: number; tax: number; total: number };
  priceBreakdown: PriceBreakdown & FamilyPriceDetails;
  payments: CustomerPaymentPlan;
  stays: CustomerStay[];
  transport: CustomerMove[];
  /** Public day entries for this option, including option-specific activities. */
  days?: PlannerProposal["days"];
  dayStays: Record<number, { title: string; anchor: string } | null>;
  differsFrom: string[];
  /** The selected option's frozen public wording. Earlier offers retain their shared copy. */
  customerTerms?: CustomerTerms;
}

export interface CustomTerm {
  id: string;
  title: string;
  content: string;
}

export interface CustomerTierDetails {
  tiers?: CustomerTierView[];
  families?: CustomerFamilyView[];
  billing?: BillingMode;
  leadName?: string;
  staffAuthoredDays?: true;
  itineraryPresentation?: "route-first";
  paymentTerms?: string;
  customTerms?: CustomTerm[];
}

export interface TierCommercialTotals {
  supplierTotal: number;
  sellingTotal: number;
  customerTax: number;
}

export interface TierResponse {
  tierId?: string;
  acceptedBy?: string;
}

export type FamilyTraveller = Traveller & FamilyMembership;
export type FamilyRoom = AssignedRoom & FamilyMembership;
export type TierService = Service & TierMembership;
export type TieredProposal = OperationalProposal;

export interface NewTier {
  id?: string;
  name: string;
  note?: string;
  sourceTierId?: string;
}

export interface ForkResult {
  proposal: OperationalProposal;
  service: Service;
}

export type { CustomerProposalDocument } from "../l-types";
export { billingOf, familiesOf, familyIdOf, familyPartyIssues, membersOf, partyCounter, partyOf, roomsOf } from "./families-model";
export { addTier, daysForTier, deleteTier, duplicateTier, forkService, mergeTierGroup, recommendedTierOf, reorderTiers, servicesForTier, tiersOf } from "./tiers-model";
export { calculatePaymentPlan, defaultSchedule, paymentPlanFor, resolvePaymentPlan } from "./payment-schedule";
export { customerTiers, staysFor, transportFor } from "./customer-tiers";
export { partyIssues, priceBreakdownFor, quoteFor, readinessWarnings, withVersionResponse } from "../l-model";
