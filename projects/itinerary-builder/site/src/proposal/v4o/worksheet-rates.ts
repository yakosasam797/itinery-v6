import { daysBetween } from "../../supply/dates";
import type { OperationalProposal } from "../l-types";
import { routeLocations } from "../proposal-route-model";
import { activityParty } from "../route-first/activity-pricing";
import { transportWorksheetRow, type TransportRow } from "../route-first/journey/arrangement-model";
import { transportModeLabel } from "../route-first/transport-mode";
import { roomPlanOf } from "../v4e/rooms-model";
import { endPlace } from "../v4j/j-model";
import { stayChargesTotal } from "../v4q/supplier-stay-charges";
import { calculateTransportCost, transportQuoteDraft } from "../v4s/transport-cost";
import { isVariantAL } from "../variant";
import { isIllustrativeQuote, type CommercialManualQuote, type CommercialServiceRow } from "./commercial";

export type CostCategory = "accommodation" | "activities" | "transport" | "other" | "optional" | "all";
export const categories = [
  { value: "accommodation", label: "Accommodation" },
  { value: "activities", label: "Activities" },
  { value: "transport", label: "Transportation" },
  { value: "optional", label: "Optional costs" },
  { value: "all", label: "All services" },
] as const;

type RateUnit = "room-night" | "guest" | "vehicle" | "total";
export interface WorksheetRow extends CommercialServiceRow {
  category: Exclude<CostCategory, "all">;
  details: string;
  transportPlan?: TransportRow;
  units: number;
  unitLabel: string;
  nights: number;
  rate: number | null;
  rateUnit: RateUnit;
  canEditRate: boolean;
}

const isActivity = (type: string) => type === "Experience" || type === "Place";
const isTransport = (type: string) => ["Transfer", "Flight", "Train", "Ferry"].includes(type);
const minor = (amount: number) => Math.round(amount * 100);
const unitCount = (quantity: number, label: string) => `${quantity} ${label}${quantity === 1 ? "" : "s"}`;

export function worksheetRow(p: OperationalProposal, row: CommercialServiceRow, optionId?: string): WorksheetRow {
  const { service, dayIndex } = row;
  const { type, customerStay: stay } = service;
  const manual = row.source === "manual" ? row.manual : undefined;
  const options = p.operations?.rateQuotes?.[service.id]?.options;
  const activityBands = type === "Experience" && isVariantAL() ? activityParty(p, service.id) : undefined;
  const transport = type === "Transfer" ? transportQuoteDraft(p, service, manual?.transport) : undefined;
  const practicalTransport = isVariantAL() && isTransport(type);
  const transportPlan = practicalTransport && optionId ? transportWorksheetRow(p, dayIndex, service, optionId) : undefined;
  const category: WorksheetRow["category"] = !row.required ? "optional" : type === "Stay" ? "accommodation"
    : isActivity(type) ? "activities" : isTransport(type) ? "transport" : "other";
  const nights = stay ? daysBetween(stay.checkIn, stay.checkOut) : 0;
  const pickedGuests = (options?.kind === "activity" ? options.participantIds : undefined) ?? p.l?.selections[service.id]?.participantIds;
  const guests = activityBands ? activityBands.adults + activityBands.children + activityBands.infants
    : pickedGuests?.length ? new Set(pickedGuests).size : Math.max(1, p.travelers - (p.infants ?? 0));
  const rooms = stay?.rooms ?? 0;
  const units = type === "Stay" ? rooms : isActivity(type) ? guests : transportPlan?.units ?? transport?.vehicle.count ?? 1;
  const unitLabel = type === "Stay" ? "room" : isActivity(type) ? "guest" : transport ? "vehicle"
    : transportPlan && type !== "Flight" ? "traveller" : "service";
  const route = p.requestedRoute ?? p.route;
  const destination = (route && p.routeDayAuthoring === "manual" ? routeLocations(route)[dayIndex] : undefined) || p.days[dayIndex]?.location || "";
  const roomCategories = stay && new Set(roomPlanOf(p, service)?.map(({ roomTypeName }) => roomTypeName));
  const details = type === "Stay" ? [endPlace(destination), stay?.roomType, stay?.mealPlan].filter(Boolean).join(" · ")
    : transportPlan ? [transportModeLabel(service), transportPlan.route !== service.title && transportPlan.route,
      transportPlan.vehicle, `Day ${dayIndex + 1}`].filter(Boolean).join(" · ")
      : [service.vehicle?.type, destination, `Day ${dayIndex + 1}`].filter(Boolean).join(" · ");
  const base = { ...row, category, details, transportPlan, units, unitLabel: unitCount(units, unitLabel), nights };
  const complex = row.source === "rate-card" || row.quoteExpired || row.missingTransportCoverage
    || Boolean(manual?.coveredByServiceId || (manual && manual.currency !== "INR"));
  const cost = row.supplierCost;
  const simple = (rateUnit: RateUnit, rate: number | null, canEditRate = true): WorksheetRow =>
    ({ ...base, rateUnit, rate, canEditRate: canEditRate && !complex });

  if (transport?.vehicle.mixed) return simple("total", cost);
  if (manual?.stayCharges?.length) {
    const [charge] = manual.stayCharges;
    return manual.stayCharges.length === 1 && charge.basis === "night" && charge.quantity === rooms && !charge.kind
      ? simple("room-night", charge.rate) : simple("total", null, false);
  }
  if (transport?.pricing.kind === "fixed" && !transport.pricing.fees) return simple("vehicle", transport.pricing.rate);
  if (transport && transport.pricing.kind !== "total") return simple("total", null, false);
  if (activityBands) return manual?.perTraveller ? simple("total", null, false) : simple("total", cost);
  if (manual?.perGuest?.quantity === guests) return simple("guest", manual.perGuest.rate);
  if (cost !== null) return simple("total", cost);
  if (stay && rooms > 0 && nights > 0 && (roomCategories?.size ?? 0) <= 1) return simple("room-night", null);
  if (transport && !practicalTransport) return simple("vehicle", null);
  if (isActivity(type)) return simple("guest", null);
  return simple("total", null);
}

export function makeWorksheetQuote(p: OperationalProposal, row: WorksheetRow, rate: number): CommercialManualQuote {
  if (!row.canEditRate || !Number.isSafeInteger(minor(rate)) || rate < 0) throw new Error("Enter a valid cost of zero or more.");
  const saved = row.source === "manual" ? row.manual : undefined;
  const source = saved && !isIllustrativeQuote(saved) ? saved : undefined;
  const { service, rateUnit, units, nights } = row;
  const stayCharges = rateUnit === "room-night" ? [{
    label: saved?.stayCharges?.[0]?.label || service.customerStay?.roomType || "Room rate",
    basis: "night" as const, quantity: units, rate,
  }] : undefined;
  const originalTransport = service.type === "Transfer" ? transportQuoteDraft(p, service, saved?.transport) : undefined;
  const transport = originalTransport && rateUnit === "vehicle"
    ? { ...originalTransport, pricing: { kind: "fixed" as const, rate } } : originalTransport;
  const amount = stayCharges ? stayChargesTotal(stayCharges, nights)
    : transport && rateUnit === "vehicle" ? calculateTransportCost(transport)
      : rateUnit === "guest" ? minor(rate) * units / 100 : rate;
  if (amount === null || !Number.isSafeInteger(minor(amount))) throw new Error("Enter a smaller rate for this service.");
  return {
    supplier: source?.supplier || service.vendorName || (service.customerStay ? service.title : ""),
    origin: source?.origin ?? "agency-data",
    currency: "INR",
    amount,
    note: source?.note,
    reference: source?.reference,
    validUntil: source?.validUntil,
    stayCharges,
    transport,
    ...(rateUnit === "guest" && { perGuest: { quantity: units, rate } }),
  };
}
