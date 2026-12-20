import type {
  OperationalProposal as BaseProposal,
  FrozenVersion as BaseVersion,
} from "./operations-model";
import type { Service } from "./model";
import type { PlannerContactDetails } from "./customer-contact";
import type {
  CustomerTierDetails,
  CustomerTierView,
  FamilyDetails,
  FamilyMembership,
  TierCommercialTotals,
  TierDetails,
  TierMembership,
  TierResponse,
} from "./v4b/contracts";
import type { PlannerProposal } from "./direction-model";
import type { RouteSetupDraft } from "./route-first/handoff";

declare module "./model" {
  interface Service extends TierMembership {}
}

declare module "./direction-model" {
  interface PlannerProposal extends Omit<CustomerTierDetails, "tiers"> {}
}

export interface Traveller extends FamilyMembership {
  id: string;
  name: string;
  age: number;
  category: "Adult" | "Child" | "Infant";
  needs: string;
  relationship?: string;
}
export interface AssignedRoom extends FamilyMembership {
  id: string;
  travellerIds: string[];
  childBeds: Record<string, "With bed" | "Without bed">;
  /** V4 · H: each guest's bed as staff set it on the New proposal page; "Find a stay" reads it. */
  beds?: Record<string, import("./v4g").OccupantBed>;
}
export interface RateTier {
  id: string;
  name: string;
  mealPlan: string;
  roomRate: number;
  singleRate: number;
  extraAdult: number;
  childWithBed: number;
  childWithoutBed: number;
  adultRate: number;
  childRate: number;
  infantRate: number;
  /** V4 · E room pricing: infant or cot charge per night (absent means free), base adults and age bands. */
  infant?: number;
  cot?: number;
  baseAdults?: number;
  childFromAge?: number;
  adultFromAge?: number;
  amount: number;
  seats: number;
  bags: number;
  cabin?: string;
}
export interface InventoryService {
  id: string;
  vendorId: string;
  vendor: string;
  title: string;
  type: Service["type"];
  location: string;
  /** Copy approved for itineraries and customer proposals. */
  description: string;
  internalNote?: string;
  image: string;
  accessibility: string;
  minAge: number;
  sample: boolean;
  flight?: {
    origin: string;
    destination: string;
    stops: number;
    checkedBaggageKg: number;
    maxLayoverMinutes: number;
    overnightLayover: boolean;
    cabin: string;
    returnIncluded: boolean;
  };
  rateCard: {
    id: string;
    serviceId: string;
    vendorId: string;
    version: number;
    from: string;
    to: string;
    currency: "INR";
    taxPercent: number;
    markupPercent: number;
    basis: "room-night" | "person" | "vehicle" | "booking";
    tiers: RateTier[];
  };
}
export interface RateSelection {
  inventoryId?: string;
  cardId?: string;
  cardVersion?: number;
  tierId: string;
  startDay: number;
  endDay: number;
  participantIds: string[];
  vehicles: number;
  bags: number;
  handBags: number;
  childBeds?: Record<string, "With bed" | "Without bed">;
  markupPercent?: number;
  manual?: {
    supplierNet: number | null;
    taxPercent: number;
    selling: number | null;
    reference: string;
    validUntil: string;
    confirmed: boolean;
    supplier?: string;
    serviceType?: string;
    seats?: number;
    bagCapacity?: number;
  };
}
export interface LDetails extends FamilyDetails {
  travellers: Traveller[];
  rooms: AssignedRoom[];
  selections: Record<string, RateSelection>;
  budget: number;
  preferences: string;
  coverage: { flights: boolean; hotels: boolean; transfers: boolean };
  plannerContact?: PlannerContactDetails & { assignedTo: string };
  /** V4 · H: the customer's email and phone from the New proposal page. Staff-only. */
  customerContact?: { email: string; phone: string };
}
type ProposalWorkspace = BaseProposal & TierDetails & { l?: LDetails; coverEditor?: import("./customer/cover-content").CoverDraft }
  & import("./v4g-ui/stay-record").GProposalDetails & import("./v4j/hotel-status").JProposalDetails & import("./v4l/l-proposal").LProposalDetails
  & {
    routeSetup?: RouteSetupDraft;
    /** The planned route supplies context for manually authored day content. */
    routeDayAuthoring?: "manual";
    /** Vehicle classes and quantities chosen in the proposal intake. */
    routeVehicles?: import("./route-first/vehicles").ProposalVehicle[];
    commercialOptions?: Record<string, import("./v4o/commercial").CommercialOption>;
    /** V4 Q proposal-level payment instructions. Option payment schedules supply amounts and dates. */
    paymentTerms?: string;
    customTerms?: import("./v4b/contracts").CustomTerm[];
  };
export type OperationalProposal = ProposalWorkspace & {
  /** Staff drafts based on a saved version, stored separately from the working proposal. */
  versionDrafts?: Record<string, ProposalWorkspace>;
  /** Highest assigned saved-version number, including deleted versions. */
  versionSequence?: number;
};
export type CustomerProposalDocument = PlannerProposal & CustomerTierDetails;
export interface CommercialSnapshot {
  proposal: OperationalProposal;
  optionPricing?: true;
  customerPricingVersion?: "aa" | "ab";
  customerTerms?: CustomerTierView["customerTerms"];
  customerPayments?: CustomerTierView["payments"];
  supplierTotal: number;
  sellingTotal: number;
  customerTax: number;
  tiers?: Record<string, TierCommercialTotals>;
  sourceCards: InventoryService[];
  captured: string;
}
export type FrozenVersion = BaseVersion & {
  document: CustomerProposalDocument;
  response?: NonNullable<BaseVersion["response"]> & TierResponse;
  commercial?: CommercialSnapshot;
  supersededBy?: string;
  parentVersionId?: string;
  share?: { token: string; url: string; sentAt: string };
};
export interface DraftBooking {
  id: string;
  acceptedVersionId: string;
  proposalId: string;
  version: number;
  created: string;
  status: "Draft";
  snapshot: CommercialSnapshot;
}
export interface RateCalculation {
  rows: { label: string; quantity: number; rate: number; amount: number }[];
  issues: string[];
  net: number;
  supplierTax: number;
  supplierTotal: number;
  sell: number;
  source?: InventoryService;
  tier?: RateTier;
}
