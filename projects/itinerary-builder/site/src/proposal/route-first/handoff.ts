import type { ProposalVehicle } from "./vehicles";

export const routeFirstVersion = "af";
export const unifiedRouteFirstVersion = "ag";
export const familyRouteFirstVersion = "ah";
export const costingRouteFirstVersion = "ai";
export const roomWorksheetRouteFirstVersion = "aj";
export const directRoomRatesVersion = "ak";
export const practicalItineraryVersion = "al";
export const dualViewItineraryVersion = "am";
export const journeySample = "v4t-rajasthan";
export const acrossRajasthanFamilyTripId = "v5g-across-rajasthan";
export const intakeMessage = "paryatech:route-first-intake";
export const handoffKey = (id: string) => `parya.route-first.handoff.${id}`;
export type JourneyWorkspaceLayout = "rail" | "compact" | "worksheet" | "editable-worksheet";

export function journeyWorkspaceLayout(value: string | null): JourneyWorkspaceLayout | undefined {
  return value === "rail" || value === "compact" || value === "worksheet" || value === "editable-worksheet" ? value : undefined;
}

export const isWorksheetLayout = (layout?: JourneyWorkspaceLayout) => layout === "worksheet" || layout === "editable-worksheet";

export function routeFirstStorageKey() {
  const params = new URLSearchParams(globalThis.location?.search);
  if (params.get("version") === dualViewItineraryVersion) return "parya.proposals.route-first.dual-view.v1";
  if (params.get("version") === practicalItineraryVersion) return "parya.proposals.route-first.practical-itinerary.v1";
  if (params.get("version") === directRoomRatesVersion) return "parya.proposals.route-first.direct-room-rates.v1";
  if (params.get("version") === roomWorksheetRouteFirstVersion) return "parya.proposals.route-first.room-worksheet.v1";
  if (params.get("version") === costingRouteFirstVersion) return "parya.proposals.route-first.costing.v1";
  if (params.get("version") === familyRouteFirstVersion) return "parya.proposals.route-first.families.v1";
  if (params.get("version") === unifiedRouteFirstVersion) return "parya.proposals.route-first.unified.v1";
  const layout = journeyWorkspaceLayout(params.get("journeyLayout"));
  return isWorksheetLayout(layout) ? `parya.proposals.route-first.${layout}.v1` : "parya.proposals.route-first.v1";
}

export interface RouteSetupDraft {
  startDate: string;
  endDate: string;
  pickup: string;
  dropOff: string;
  sameDropOff: boolean;
  stops: { id: string; city: string; nights: number }[];
}

export interface RouteFirstFamilyRequest {
  id: string;
  name: string;
  adults: string;
  childAges: string[];
  /** Matches an age slot to a saved traveller when editing requirements. */
  childIds?: (string | undefined)[];
  infants: string;
  rooms: string;
  adultExtraBeds: string;
  childExtraBeds: string;
  childrenWithoutBed: string;
}

export interface RouteFirstIntake {
  id: string;
  queryId: string;
  manualDays?: boolean;
  request: {
    leadName: string;
    phone: string;
    email: string;
    destination: string;
    startingLocation: string;
    adults: string;
    infants: string;
    childAges: string[];
    rooms: string;
    adultExtraBeds: string;
    childExtraBeds: string;
    childrenWithoutBed: string;
    vehicles: string;
    transport?: ProposalVehicle[];
    families?: RouteFirstFamilyRequest[];
    assignee: string;
    assignees?: string[];
    assignmentRoster?: string[];
    startDate: string;
    endDate: string;
  };
}

export interface RouteFirstHandoff extends RouteFirstIntake {
  route: Omit<RouteSetupDraft, "endDate" | "sameDropOff">;
}
