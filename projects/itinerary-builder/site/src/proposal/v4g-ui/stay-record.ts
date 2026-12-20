/**
 * V4 · G: what a selected stay carries once staff add it from "Find a stay": the requirement as requested,
 * the chosen offer exactly as the finder resolved it (room types, meal plan, lines, warnings), and the
 * hotel's status. A hotel-proposed alternative sits beside the requirement and never overwrites it.
 * Everything here is staff-only (cost, supplier, notes): customer pages read only `Service.customerStay`.
 */
import type { CandidateOffer, HotelAlternative } from "../v4g";
import type { StayRequirementDraft } from "./requirement";

export type HotelStatus = "rate-matched" | "awaiting" | "confirmed" | "declined" | "alternative";

export const hotelStatuses: { value: HotelStatus; label: string; tone: "success" | "warning" | "danger" | "info" | "neutral"; description: string }[] = [
  { value: "rate-matched", label: "Rate matched", tone: "info", description: "The rate card covers the requirement. Not yet checked with the hotel." },
  { value: "awaiting", label: "Awaiting hotel confirmation", tone: "warning", description: "Sent to the hotel; waiting for their reply." },
  { value: "confirmed", label: "Hotel confirmed", tone: "success", description: "The hotel confirmed the rooms as requested." },
  { value: "declined", label: "Hotel declined", tone: "danger", description: "The hotel can't take this requirement. Find another stay." },
  { value: "alternative", label: "Alternative offered", tone: "warning", description: "The hotel proposed a different arrangement." },
];
export const statusMeta = (status: HotelStatus) => hotelStatuses.find(({ value }) => value === status)!;

export interface GStayRecord {
  serviceId: string;
  /** The requirement as requested when the stay was chosen. A hotel's reply never changes it. */
  requirement: StayRequirementDraft;
  /** The chosen hotel's offer, frozen as resolved when staff selected it. */
  offer: CandidateOffer;
  cardRevision: number;
  checkIn: string;
  checkOut: string;
  selectedAt: string;
  status: HotelStatus;
  statusAt: string;
  statusNote?: string;
  /** What the hotel proposed instead, shown as "Requested vs Hotel proposed". */
  alternative?: HotelAlternative;
  history: { status: HotelStatus; at: string; note?: string }[];
}

export interface GProposalDetails {
  /** Saved "Find a stay" requirements, one per check-in day. */
  stayRequirements?: StayRequirementDraft[];
  /** Stays chosen in "Find a stay", by service id. */
  gStays?: Record<string, GStayRecord>;
}

/** The status a fresh selection starts with: anything to confirm means the hotel must reply first. */
export function initialStatus(offer: CandidateOffer): HotelStatus {
  return offer.match === "full" && !offer.needsConfirmation.length && !offer.totalIsEstimate
    && offer.specialRequestStatus.every(({ status }) => status === "confirmed") ? "rate-matched" : "awaiting";
}
