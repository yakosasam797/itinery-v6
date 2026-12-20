import * as base from "./operations-model";
import { createFormatters } from "@paryatech/format";
import type { CustomerPreviewLayout } from "./customer-preview-layouts";
import {
  blankProposal,
  dateAt,
  modeFor,
  quoteBreakdown,
  type PlannerProposal,
  type TravelQuery,
} from "./direction-model";
import { images, uid, type Service } from "./model";
import { orderedServices } from "./service-order";
import { applyProposalRoute } from "./proposal-route-model";
import { stayRoomsOf } from "./v4e/rooms-model";
import { withEdgeExamples } from "./v4e/edge-cases";
import { withoutTravellerNames } from "./v4e/traveller-labels";
import { activateV4Rates, reconcileV4Rates, supplyOfferings, v4RateBlockers, v4RateFor, v4RatesActive, v4VendorNames } from "./v4-rate-quotes";
import type { SupplyData } from "../supply";
import { publicCustomerContact } from "./customer-contact";
import { migratedDayMedia, publicPastGuests } from "./customer/customer-data";
import { publicWeatherOverride } from "../weather/weather-normals";
import { readBrandKit } from "../brand/brand-storage";
import { publicTravellerPhotos, publishableTravellerFeedback } from "./traveller-feedback";
import { assignee } from "./team";
import { addDays } from "../supply/dates";
import {
  addInventoryLine,
  calculateRate,
  customerFlightSummary,
  inventoryOfferings,
  publicInventoryCopy,
  readInventory,
} from "./l-inventory";
import type {
  AssignedRoom,
  CustomerProposalDocument,
  DraftBooking,
  FrozenVersion,
  LDetails,
  OperationalProposal,
  Traveller,
} from "./l-types";
import { coverDocument, coverPhotoUrl, resolvedCover, suggestCover } from "./customer/cover-content";
import { customerItinerary } from "./customer/customer-itinerary";
import { customerPreviewLayout } from "./customer-preview-layouts";
import { heritageExample, heritageExampleStops, journeyPhotos } from "./example-journey-atlas";
import { breakdownMismatch, customerPriceBreakdown } from "./l-price-breakdown";
import { isRouteFirst, isVariantAG, isVariantAL, isVariantB, isVariantE, isVariantG, isVariantH, isVariantJ, isVariantK, isVariantO, isVariantP, isVariantQ, isVariantR, isVariantS, isVariantT } from "./variant";
import { routeFirstStorageKey } from "./route-first/handoff";
import { routeDayContext } from "./route-first/model";
import { withStandardDemoOption } from "./route-first/demo-option";
import { withV5GFamilyTrip } from "./route-first/family-trip-example";
import { withAcrossRajasthanFamilyTrip } from "./route-first/across-rajasthan-example";
import { commercialSummary, reconcileCommercialOptions } from "./v4o/commercial";
import { detailedSellingContext } from "./v4p/detailed";
import { costingStayCoverageIssues } from "./v4r/stay-costing-rooming-model";
import { publicPlan } from "./v4h/day-plan";
import { withGExamples } from "./v4g-ui/demo-proposals";
import { hasProposalBookingTerms, visibleCustomTerms, withoutLegacyQScheduleCopy } from "./v4n/n-terms-model";
import { billingOf, customerFamilies, familyPartyIssues } from "./v4b/families-model";
import { customerTiers } from "./v4b/customer-tiers";
import { defaultSchedule, paymentPlanFor, resolvePaymentPlan } from "./v4b/payment-schedule";
import { bookingProposalForTier, forkService, proposalForTier, recommendedTierOf, tiersOf } from "./v4b/tiers-model";
import type { PaymentDates } from "./v4b/contracts";
export * from "./operations-model";
export { withVersionResponse } from "./v4b/version-response";
export type { OperationalProposal, FrozenVersion } from "./l-types";
export const operationsStorageKey = "parya.proposals.l.v1";
export const sOperationsStorageKey = "parya.proposals.v4s.v1";
const tOperationsStorageKey = "parya.proposals.v4t.v1";
export const proposalWorkspaceStorageKey = () => {
  if (isRouteFirst()) return routeFirstStorageKey();
  if (isVariantT()) return tOperationsStorageKey;
  return isVariantS() ? sOperationsStorageKey : operationsStorageKey;
};
/** Saved proposals that could not be read are copied here, untouched, so the rest stay editable. */
export const quarantineStorageKey = "parya.proposals.l.v1.unreadable";
export const bookingStorageKey = "parya.bookings.l.v1";
export const templateStorageKey = "parya.proposals.l.templates";
const format = createFormatters();
export const operations = (p: OperationalProposal) =>
  base.operations(p) as Omit<base.Operations, "versions"> & {
    versions: FrozenVersion[];
  };

export function proposalForSavedVersion(record: OperationalProposal, version?: FrozenVersion): OperationalProposal {
  const snapshot = version?.commercial?.proposal;
  if (!snapshot || !version) return record;
  const revisions = record.versionDrafts;
  const draft = revisions && Object.hasOwn(revisions, version.id) ? revisions[version.id] : {
    ...snapshot,
    customerLayout: version.document.customerLayout ?? snapshot.customerLayout,
    brandKit: version.document.brandKit ?? snapshot.brandKit,
  };
  const current = operations(record);
  return { ...draft, id: record.id, operations: { ...operations(draft), versions: current.versions, archived: current.archived } };
}

export function replaceProposalVersionDraft(record: OperationalProposal, next: OperationalProposal, versionId: string): OperationalProposal {
  const { versionDrafts, versionSequence, ...draft } = next;
  const current = operations(record);
  const changed = operations(draft);
  return {
    ...record,
    operations: { ...current, versions: changed.versions, archived: changed.archived },
    versionDrafts: {
      ...record.versionDrafts,
      [versionId]: { ...draft, operations: { ...changed, versions: [] } },
    },
  };
}

export function details(p: OperationalProposal): LDetails {
  return (
    p.l || {
      travellers: [],
      rooms: [],
      selections: {},
      budget: 0,
      preferences: "",
      coverage:
        modeFor(p) === "Simple"
          ? { flights: false, hotels: p.days.length > 1, transfers: false }
          : { flights: true, hotels: true, transfers: true },
    }
  );
}
export function partyPatch(
  p: OperationalProposal,
  travellers: Traveller[],
  rooms: AssignedRoom[],
): Partial<OperationalProposal> {
  const adults = travellers.filter((t) => t.category === "Adult"),
    children = travellers.filter((t) => t.category === "Child"),
    infants = travellers.filter((t) => t.category === "Infant");
  return {
    travelers: travellers.length,
    children: children.length,
    infants: infants.length,
    rooms: rooms.length,
    l: { ...details(p), travellers, rooms },
    operations: {
      ...operations(p),
      ratesReviewed: false,
      rooms: rooms.map((room) => ({
        id: room.id,
        adults: adults.filter((t) => room.travellerIds.includes(t.id)).length,
        childAges: children
          .filter((t) => room.travellerIds.includes(t.id))
          .map((t) => t.age),
        infants: infants.filter((t) => room.travellerIds.includes(t.id)).length,
        childBeds: children.some(
          (t) =>
            room.travellerIds.includes(t.id) &&
            room.childBeds[t.id] === "With bed",
        )
          ? "With bed"
          : "Without bed",
      })),
    },
  };
}
export function partyIssues(p: OperationalProposal, variantB = isVariantB()): string[] {
  const l = details(p),
    issues: string[] = [];
  if (l.travellers.length !== p.travelers)
    issues.push(
      isVariantE() ? "Add a record for every traveller in Travellers and rooms." : "Add a named record for every traveller in Travellers and rooms.",
    );
  if (
    l.travellers.some(
      (t) =>
        // V4 · E: the agency records family names only, so travellers need no name.
        (!isVariantE() && !t.name.trim()) || !Number.isInteger(t.age) || t.age < 0 || t.age > 110,
    )
  )
    issues.push(isVariantE() ? "Every traveller needs a valid age." : "Every traveller needs a name and valid age.");
  if (new Set(l.travellers.map((t) => t.id)).size !== l.travellers.length)
    issues.push("Traveller identities must be unique.");
  if (
    l.travellers.some((t) =>
      t.category === "Adult"
        ? t.age < 12
        : t.category === "Infant"
          ? t.age >= 2
          : variantB ? t.age < 0 || t.age > 17 : t.age < 2 || t.age >= 12,
    )
  )
    issues.push(
      variantB ? "Use Adult for age 12+, Child for age 0–17 and Infant for age under 2."
        : "Use Adult for age 12+, Child for age 2–11 and Infant for age under 2.",
    );
  const ids = l.rooms.flatMap((r) => r.travellerIds);
  if (
    !variantB && (ids.length !== l.travellers.length ||
    new Set(ids).size !== ids.length ||
    l.travellers.some((t) => !ids.includes(t.id)))
  )
    issues.push("Assign every traveller to exactly one room.");
  if (l.rooms.length !== (variantB ? p.rooms ?? 1 : p.rooms || 1))
    issues.push("Room assignments must match the saved room count.");
  // V4 · E: staff decide who shares a room (a children's room is fine), so there is no adult-per-room rule.
  if (
    !isVariantE() && !isVariantQ() &&
    l.rooms.some(
      (r) =>
        !l.travellers.some(
          (t) => r.travellerIds.includes(t.id) && t.category === "Adult",
        ),
    )
  )
    issues.push("Each room needs at least one adult.");
  return variantB ? [...issues, ...familyPartyIssues(p)] : issues;
}
function selectionFor(p: OperationalProposal, s: Service, variantB = isVariantB()) {
  const selection = p.l?.selections[s.id];
  return selection && (variantB || p.tiers?.length || p.l?.families?.length) && !selection.participantIds.length && p.l?.travellers.length
    ? { ...selection, participantIds: p.l.travellers.map(({ id }) => id) } : selection;
}

function savedLineQuote(p: OperationalProposal, s: Service) {
  const selection = selectionFor(p, s);
  if (!selection || (v4RatesActive(p) && !selection.manual)) return;
  const variantB = isVariantB() || !!p.tiers?.length || !!p.l?.families?.length;
  const rateProposal = variantB && s.type === "Flight" && selection.participantIds.length
    ? { ...p, travelers: selection.participantIds.length } : p;
  return calculateRate(rateProposal, selection);
}

/** V4 · G: a stay chosen in "Find a stay" carries its own resolved supplier total (sold at cost before margin). */
function gStayTotal(p: OperationalProposal, s: Service): number | undefined {
  // V4 · J: a hotel with no rate card is priced by the total the hotel quoted (0 = price on request).
  const j = isVariantJ() ? p.jHotels?.[s.id] : undefined;
  if (j?.source === "on-request") return j.quotedTotal ?? 0;
  return isVariantG() ? p.gStays?.[s.id]?.offer.total : undefined;
}
export function lineAmount(p: OperationalProposal, s: Service): number {
  const g = gStayTotal(p, s);
  if (g !== undefined) return g;
  const rate = v4RateFor(p, s);
  if (rate && rate.mode !== "manual")
    return rateState(p, s) === "Unpriced" ? 0 : rate.pin?.result.sellEstimate ?? 0;
  const result = savedLineQuote(p, s);
  return !result || (v4RatesActive(p) && result.issues.length) ? 0 : result.sell;
}
export function supplierCostFor(p: OperationalProposal, s: Service): number {
  const g = gStayTotal(p, s);
  if (g !== undefined) return g;
  const rate = v4RateFor(p, s);
  if (rate && rate.mode !== "manual")
    return rateState(p, s) === "Unpriced" ? 0 : rate.pin?.result.total ?? 0;
  const result = savedLineQuote(p, s);
  return !result || (v4RatesActive(p) && result.issues.length) ? 0 : result.supplierTotal;
}
export function rateState(p: OperationalProposal, s: Service): base.RateState {
  const g = gStayTotal(p, s);
  if (g !== undefined) return g > 0 ? "Priced" : "Unpriced";
  const rate = v4RateFor(p, s);
  if (rate && rate.mode !== "manual") {
    if (v4RateBlockers(rate).length) return "Unpriced";
    return rate.pin?.result.sellEstimate === 0 ? "Included at no charge" : "Priced";
  }
  const result = savedLineQuote(p, s);
  return !result || result.issues.length
    ? "Unpriced"
    : result.sell === 0
      ? "Included at no charge"
      : "Priced";
}
export function pricedProposal(p: OperationalProposal) {
  return {
    ...p,
    days: p.days.map((d) => ({
      ...d,
      services: d.services.map((s) => ({
        ...s,
        price: lineAmount(p, s),
        cost: supplierCostFor(p, s),
      })),
    })),
  };
}

function accommodationIssues(p: OperationalProposal, services: Service[]) {
  const l = details(p);
  if (!l.coverage.hotels) return [];
  const issues: string[] = [];
  for (let night = 1; night < p.days.length; night++) {
    const date = dateAt(p.start, night - 1);
    let planned = false;
    const groups = services.flatMap((service) => {
      if (service.type !== "Stay") return [];
      const rate = v4RateFor(p, service);
      if (rate && rate.mode !== "manual") {
        const request = rate.pin?.request;
        const covers = !rate.blocker && request?.kind === "stay" && request.date <= date &&
          date < addDays(request.date, request.nights);
        if (covers && request.roomPlan) planned = true;
        return covers ? [request.roomIds ?? l.rooms.map(({ id }) => id)] : [];
      }
      const selection = l.selections[service.id];
      return selection && selection.startDay <= night && selection.endDay > night
        ? [l.rooms.map(({ id }) => id)] : [];
    });
    if (planned) {
      // V4 · E: stays carry their own rooms, so check that each traveller sleeps somewhere exactly once.
      const sleeping = services.flatMap((service) => {
        const rate = v4RateFor(p, service);
        const request = service.type === "Stay" && rate?.mode !== "manual" && !rate?.blocker ? rate?.pin?.request : undefined;
        return request?.kind === "stay" && request.date <= date && date < addDays(request.date, request.nights)
          ? stayRoomsOf(p, request).flatMap(({ travellerIds }) => travellerIds) : [];
      });
      const twice = new Set(sleeping).size !== sleeping.length;
      if (twice || l.travellers.some(({ id }) => !sleeping.includes(id)))
        issues.push(`Day ${night}: ${twice ? "a traveller is in two rooms" : "a traveller has no room"} on this night.`);
      continue;
    }
    const assigned = groups.flat();
    const overlap = v4RatesActive(p) ? new Set(assigned).size !== assigned.length : groups.length > 1;
    const missing = !groups.length || (v4RatesActive(p) && l.rooms.some(({ id }) => !assigned.includes(id)));
    if (missing || overlap)
      // V4 · L: while rooms are not decided there are no "saved rooms" to speak of.
      issues.push(`Day ${night}: ${overlap ? "overlapping accommodation" : "accommodation is missing"}${p.lRoomsPlanned === false ? "" : " for the saved rooms"}.`);
  }
  return issues;
}

export function quoteFor(p: OperationalProposal, tierId?: string, variantB = isVariantB()) {
  if (variantB && isVariantO()) {
    const commercial = commercialSummary(p, tierId);
    const base = commercial.preTaxTotal ?? 0;
    const profit = commercial.margin ?? 0;
    return {
      base,
      margin: 0,
      tax: commercial.customerTax ?? 0,
      total: commercial.sellingTotal ?? 0,
      unpriced: commercial.missing,
      complete: commercial.state === "priced",
      supplier: commercial.supplierTotal,
      profit,
      marginPercent: base ? (profit / base) * 100 : 0,
    };
  }
  const scoped = proposalForTier(p, tierId);
  const services = scoped.days.flatMap((d) => d.services).filter((s) => !s.optional),
    unpriced = services.filter((s) => rateState(p, s) === "Unpriced").length;
  // The engine's sell includes the card markup. The existing proposal markup
  // is an additional agency charge, and proposal tax is the customer's tax.
  const fixed = variantB && p.quotedPrice !== undefined && !p.pricing;
  const q = fixed ? quoteBreakdown(scoped) : quoteBreakdown(pricedProposal({ ...scoped, quotedPrice: undefined }));
  const supplier = services.reduce((sum, s) => sum + supplierCostFor(p, s), 0),
    profit = q.base + q.margin - supplier;
  return {
    ...q,
    unpriced,
    complete: fixed || (services.length > 0 && unpriced === 0 &&
      (!v4RatesActive(p) || accommodationIssues(p, services).length === 0)),
    supplier,
    profit,
    marginPercent: q.base + q.margin ? (profit / (q.base + q.margin)) * 100 : 0,
  };
}
interface ReadinessOptions {
  includeServiceRateIssues?: boolean;
  variantB?: boolean;
  tierId?: string;
}

function commonReadiness(p: OperationalProposal, variantB: boolean): string[] {
  const issues = partyIssues(p, variantB);
  if (!p.title.trim() || !p.client.trim())
    issues.push("Add a proposal title and customer.");
  if (!p.days.every((d) => d.location.trim()))
    issues.push("Set the place for every itinerary day.");
  if (!(variantB && isVariantO()) && !p.days.every((d) => d.title.trim() && d.description.trim()))
    issues.push("Give every day a title and customer story.");
  return issues;
}

function commercialOptionIssues(p: OperationalProposal, optionId: string): string[] {
  const tier = tiersOf(p).find(({ id }) => id === optionId);
  if (!tier) return ["Choose an option that belongs to this proposal."];
  if (isVariantR()) {
    const rooming = costingStayCoverageIssues(p, optionId);
    if (rooming.length) return rooming;
  }
  const summary = commercialSummary(p, optionId);
  if (summary.missing) {
    return [`${summary.missing} ${summary.missing === 1 ? "service needs" : "services need"} pricing in Costing.`];
  }
  if (summary.state !== "priced") return ["Set a final customer price in Costing."];
  if (isVariantP()) {
    const review = detailedSellingContext(p, optionId);
    if (review.issues.length) return review.issues;
  }
  if (!proposalForTier(p, optionId).days.every(({ title, description, plan, services }) =>
    title.trim() || description.trim() || plan?.some(({ serviceId, title, description }) => !serviceId && (title.trim() || description.trim())) || services.length))
    return ["Add a title, place or service to each itinerary day."];
  if (priceBreakdownFor(p, optionId)?.status !== "ready") return [breakdownMismatch];
  const issues = paymentPlanFor(p, tier.id).issues.filter(({ severity }) => severity === "error")
    .map(({ message }) => scheduleChecklistItem(tier.name, tiersOf(p).length, message));
  const names = vendorNamesFor(p).map((name) => name.toLowerCase());
  if (names.some((name) => tier.name.toLowerCase().includes(name))) {
    issues.push("Remove the supplier name from this option name before sharing.");
  }
  return [...new Set(issues)];
}

export function shareableCommercialOptionIds(p: OperationalProposal): string[] {
  return tiersOf(p).filter(({ id }) => !commercialOptionIssues(p, id).length).map(({ id }) => id);
}

function tierReadiness(p: OperationalProposal, tierId: string | undefined, includeServiceRateIssues: boolean, variantB: boolean): string[] {
  const issues: string[] = [];
  const scoped = proposalForTier(p, tierId);
  const { days } = scoped;
  const l = details(p);
  const q = quoteFor(p, tierId, variantB);
  const services = days.flatMap(({ services }) => services).filter((s) => !s.optional);
  const fixed = variantB && p.quotedPrice !== undefined && !p.pricing;
  services.forEach((s) => {
    const result = savedLineQuote(p, s);
    const rate = v4RateFor(p, s);
    if (includeServiceRateIssues && !fixed) {
      if (rate && rate.mode !== "manual")
        v4RateBlockers(rate).forEach((message) =>
          issues.push(`${s.title}: ${message}`),
        );
      else if (!result)
        issues.push(
          `${s.title}: request or enter a confirmed supplier quote in Costing.`,
        );
      else
        result.issues.forEach((message) =>
          issues.push(`${s.title}: ${message}`),
        );
    }
    if (!s.description.trim())
      issues.push(`${s.title}: add a customer description.`);
  });
  if (!q.complete || q.total <= 0)
    issues.push(
      "Complete every included service rate before creating a version.",
    );
  if ((v4RatesActive(p) || variantB) && q.complete && !customerTierDocument(p, tierId, p.customerLayout, variantB).priceBreakdown)
    issues.push(breakdownMismatch);
  if (l.budget > 0 && q.complete && q.total > l.budget)
    issues.push(
      `The quote exceeds the saved budget of ${format.money(l.budget, { minimumFractionDigits: 0 })}. Adjust costs or agree a revised budget.`,
    );
  if (!fixed && l.coverage.flights && !services.some((s) => s.type === "Flight"))
    issues.push("Add the required return flight service.");
  if (!fixed) issues.push(...accommodationIssues(p, services));
  if (!fixed && l.coverage.transfers && days.length) {
    if (!days[0].services.some((s) => s.type === "Transfer"))
      issues.push("Add the arrival private airport transfer.");
    if (!days.at(-1)!.services.some((s) => s.type === "Transfer"))
      issues.push("Add the departure private airport transfer.");
    days.slice(1, -1).forEach((d, i) => {
      if (
        d.location !== days[i].location &&
        !d.services.some((s) => s.type === "Transfer")
      )
        issues.push(`Day ${i + 2}: add the inter-hotel private transfer.`);
    });
  }
  return issues;
}

export function readiness(p: OperationalProposal, { includeServiceRateIssues = true, variantB = isVariantB(), tierId }: ReadinessOptions = {}): string[] {
  const issues = commonReadiness(p, variantB);
  const commercial = variantB && isVariantO();
  if (!hasProposalBookingTerms(p)) {
    const section = isVariantAG() ? "Proposal content" : commercial ? "Inclusions & terms" : "Costing";
    issues.push(`Add payment and cancellation terms in ${section}.`);
  }
  if (!commercial && !operations(p).ratesReviewed) issues.push("Review the current supplier rates and terms in Costing.");
  const tiers = tiersOf(p);
  const selected = variantB && !tierId ? tiers : [tiers.find(({ id }) => id === tierId) ?? recommendedTierOf(p)];
  const vendorNames = variantB ? vendorNamesFor(p).map((name) => name.toLowerCase()) : [];
  const optionNames = tiers.map(({ name }) => name.trim().toLowerCase());
  if (variantB && (tiers.length > 4 || new Set(tiers.map(({ id }) => id)).size !== tiers.length ||
    tiers.some(({ id, name }) => !id || !name.trim() || name.trim().length > 24) || new Set(optionNames).size !== tiers.length)) {
    issues.push("Give each of up to four options a unique name of 1 to 24 characters.");
  }
  if (commercial) {
    if (tierId) return [...issues, ...commercialOptionIssues(p, tierId)];
    if (shareableCommercialOptionIds(p).length) return issues;
    return [...issues, ...tiers.flatMap(({ id, name }) => commercialOptionIssues(p, id)
      .map((message) => tiers.length > 1 ? `${name}: ${message}` : message))];
  }
  for (const tier of selected) {
    const prefix = variantB && tiers.length > 1 ? tier.name + ": " : "";
    issues.push(...tierReadiness(p, tier.id, includeServiceRateIssues, variantB).map((message) => prefix + message));
    if (!variantB) continue;
    if (vendorNames.some((name) => tier.name.toLowerCase().includes(name)))
      issues.push(prefix + "Remove the supplier name from this option name before sharing.");
    const scheduleIssues = paymentPlanFor(p, tier.id).issues.filter(({ severity }) => severity === "error");
    issues.push(...scheduleIssues.filter(({ stepId, field }, index) => !field || !scheduleIssues.slice(0, index).some((issue) => issue.stepId === stepId && issue.field === field))
      .map(({ message }) => scheduleChecklistItem(tier.name, tiers.length, message)));
  }
  return [...new Set(issues)];
}

function scheduleChecklistItem(option: string, optionCount: number, message: string) {
  return `${optionCount > 1 ? `${option} payment` : "Payment"} schedule: ${message}`;
}

export function readinessWarnings(p: OperationalProposal, tierId?: string): string[] {
  const tiers = tiersOf(p);
  const commercialOptions = isVariantO() && !tierId ? shareableCommercialOptionIds(p) : undefined;
  const warnings = tiers.filter(({ id }) => tierId ? id === tierId : !commercialOptions || commercialOptions.includes(id)).flatMap((tier) => {
    const { issues, payers } = paymentPlanFor(p, tier.id);
    const percentOverflow = issues.some(({ code }) => code === "percent-overflow");
    const overcharged = new Set(issues.filter(({ code }) => code === "fixed-overflow").map(({ familyId }) => familyId));
    const messages: string[] = [];
    const zeroBalances = new Set<string>();
    for (const { severity, code, familyId, message } of issues) {
      if (severity !== "warning") continue;
      if (code === "fixed-reduced" && (percentOverflow || overcharged.has(familyId))) continue;
      if (code === "zero-balance") {
        if (familyId && !percentOverflow && !overcharged.has(familyId)) zeroBalances.add(familyId);
      } else messages.push(message);
    }
    const families = payers.filter(({ familyId }) => zeroBalances.has(familyId)).map(({ name }) => name);
    if (families.length) messages.push(`Balance is ₹0 for ${new Intl.ListFormat("en").format(families)}. Remove a step or lower an amount.`);
    return [...new Set(messages)].map((message) => scheduleChecklistItem(tier.name, tiers.length, message));
  });
  if (!isVariantP() && p.quotedPrice !== undefined && !p.pricing && (p.l?.families?.length ?? 0) > 1)
    warnings.push("Family shares are hidden because the quote is a single fixed price.");
  return warnings;
}
export function coverSuggestions(proposal: PlannerProposal, layout = proposal.customerLayout) {
  const variant = { "trip-guide": "guide", "heritage-atlas": "heritage", "journey-rajasthan": "rajasthan", "journey-bali": "bali" } as const;
  const selected = variant[customerPreviewLayout(layout)];
  const trip = customerItinerary(proposal, readBrandKit(), false, journeyPhotos, "", selected,
    proposal.id === heritageExample.id ? heritageExampleStops : undefined);
  return suggestCover(proposal, trip.coverChoices);
}

export function customerDocument(
  p: OperationalProposal,
  layout = p.customerLayout,
  { variantB = isVariantB(), ...dates }: PaymentDates & { variantB?: boolean } = {},
): CustomerProposalDocument {
  // V4 · E: agencies record family names only, so customer pages never carry a traveller's name.
  const e = variantB && isVariantE();
  if (e) p = withoutTravellerNames(p);
  const doc = customerTierDocument(p, undefined, layout, variantB);
  if (!variantB) return doc;
  const safe = customerCopyFor(p);
  const families = customerFamilies(p).map((family) => ({ ...family, name: safe(family.name) || "Your family" }));
  return {
    ...doc,
    tiers: customerTiers(p, dates),
    families,
    billing: doc.priceBreakdown?.fixed ? "lead" : billingOf(p),
    // V4 · E: the lead is a family ("Maya's family accepts for both families"), never a traveller's name.
    leadName: e && families.length > 1 ? families[0].name : safe(p.client),
  };
}

export function customerTierDocument(p: OperationalProposal, tierId?: string, layout = p.customerLayout, variantB = true): CustomerProposalDocument {
  // V4 · E: no traveller names on customer pages; "Where you'll stay" lists each family's rooms by count.
  const e = variantB && isVariantE();
  const commercial = variantB && isVariantO() ? commercialSummary(p, tierId) : undefined;
  if (e) p = withoutTravellerNames(p);
  const scoped = proposalForTier(p, tierId);
  const prepared = commercial ? scoped : pricedProposal(scoped),
    doc: CustomerProposalDocument = base.customerDocument(prepared),
    detailsForTrip = details(p);
  const safe = variantB ? customerCopyFor(p) : publicInventoryCopy;
  const authoredContent = variantB && isVariantAL();
  if (p.routeDayAuthoring === "manual") doc.staffAuthoredDays = true;
  const isBaliSample = p.queryId === "QRY-L-BALI";
  const l = isBaliSample || variantB ? {
    ...detailsForTrip,
    travellers: detailsForTrip.travellers.map((traveller) => ({
      ...traveller,
      name: isBaliSample && traveller.name === "Rahul's mother" ? "Sunita Sharma"
        : variantB ? safe(traveller.name) : traveller.name,
    })),
  } : detailsForTrip;
  const bookingTerms = isVariantQ() ? withoutLegacyQScheduleCopy(doc.terms) : doc.terms;
  doc.terms = safe(isVariantQ() && !authoredContent ? [bookingTerms, p.paymentTerms].filter(Boolean).join("\n") : bookingTerms);
  if (authoredContent) {
    doc.itineraryPresentation = "route-first";
    if (p.paymentTerms) doc.paymentTerms = safe(p.paymentTerms);
  }
  const customTerms = isVariantQ() ? visibleCustomTerms(p.customTerms)?.map(({ id, title, content }) => ({
    id, title: safe(title), content: safe(content),
  })).filter(({ title, content }) => title.trim() && content.trim()) : undefined;
  if (customTerms?.length) doc.customTerms = customTerms;
  if (variantB) {
    doc.title = safe(doc.title);
    doc.intro = safe(doc.intro);
    doc.inclusions = safe(doc.inclusions);
    doc.exclusions = safe(doc.exclusions);
  }
  const planner = v4RatesActive(p) ? assignee(operations(p).owner) : null;
  const travellerPhotos = v4RatesActive(p) ? publicTravellerPhotos(p.travellerPhotos) : [];
  if (travellerPhotos.length) doc.travellerPhotos = travellerPhotos;
  const guestPhotos = publicPastGuests(p.pastGuests);
  if (guestPhotos.length) doc.pastGuests = guestPhotos;
  // V4 · K: an infant is a child of 0 or 1, so the customer's party lists their ages with the other children's.
  const kChildren = isVariantK() && !isVariantQ();
  doc.childAges = l.travellers.flatMap((traveller) => (traveller.category === "Child" || (kChildren && traveller.category === "Infant"))
    && typeof traveller.age === "number" ? [traveller.age] : []);
  if (planner) {
    const entered = l.plannerContact?.assignedTo === planner.name ? l.plannerContact : undefined;
    doc.customerContact = publicCustomerContact({ ...planner, ...entered });
  }
  doc.days = doc.days.map((d) => ({
    ...d,
    ...(authoredContent && { location: d.location.trim() || routeDayContext(p, d.id) || "" }),
    ...(doc.staffAuthoredDays && { image: coverPhotoUrl(d.image) ?? "" }),
    ...(variantB && { title: safe(d.title), description: safe(d.description) }),
    media: migratedDayMedia(p.days.find((day) => day.id === d.id) ?? d),
    // V4 · H: the day editor's timed plan lines (customer copy only).
    ...(variantB && isVariantH() ? { plan: publicPlan(p.days.find((day) => day.id === d.id)?.plan, safe, authoredContent)
      ?.filter(({ serviceId }) => !commercial || !serviceId || d.services.some(({ id }) => id === serviceId)) } : {}),
    weatherOverride: publicWeatherOverride(p.days.find((day) => day.id === d.id)?.weatherOverride),
    services: orderedServices(
      d.services,
      p.days.find((day) => day.id === d.id)?.serviceOrder,
    ).map((s) => {
      const source = p.days.find((day) => day.id === d.id)!.services.find((line) => line.id === s.id)!;
      const travellerFeedback = v4RatesActive(p) ? publishableTravellerFeedback(source.travellerFeedback) : undefined;
      const rate = v4RateFor(p, source);
      const fromCard = rate && rate.mode !== "manual";
      const pin = fromCard && !rate.blocker ? rate.pin : undefined;
      const commercialLine = commercial?.services.find(({ service }) => service.id === source.id);
      const request = (commercialLine?.source === "rate-card" ? commercialLine.rateCard?.request : undefined) ?? pin?.request;
      const selection = selectionFor(p, source, variantB),
        result = selection ? calculateRate(p, selection) : undefined,
        item = result?.source ?? (selection?.manual?.reference === "Bali demo inventory quote"
          ? readInventory().find(({ id }) => id === selection.inventoryId) : undefined);
      const roomText =
        s.type === "Stay" && !e
          ? (request?.kind === "stay" && request.roomPlan ? stayRoomsOf(p, request) : l.rooms)
              .flatMap((room, i) => {
                if (request?.kind === "stay" && request.roomIds && !request.roomIds.includes(room.id)) return [];
                const guests = l.travellers.filter((t) =>
                  room.travellerIds.includes(t.id),
                );
                if (!guests.length) return [];
                return [`Room ${i + 1}: ${guests.map((t) => (t.category === "Child" ? `${t.name} (child age ${t.age}, ${((request?.kind === "stay" && request.roomPlan ? undefined : selection?.childBeds?.[t.id]) || room.childBeds[t.id] || "Without bed").toLowerCase()})` : t.name)).join(", ")}${guests.length === 1 ? " · single occupancy" : ""}.`];
              })
              .join(" ")
          : "";
      const participantIds = request?.kind === "activity" ? request.participantIds : selection?.participantIds;
      const participants = l.travellers.filter((t) => participantIds?.includes(t.id));
      const participantNames = participants.map(({ name }) => name.trim()).filter(Boolean);
      const participation =
        s.type === "Experience" && participants.length < l.travellers.length && participantNames.length
          ? `Participating: ${participantNames.join(", ")}.`
          : "";
      const capacity =
        !v4RatesActive(p) && !fromCard && item?.type === "Transfer" && result?.tier
          ? `${selection!.vehicles} × ${result.tier.name}; ${result.tier.seats} seats and ${result.tier.bags} bag-equivalents per vehicle. ${selection!.bags} suitcases + ${selection!.handBags} hand bags.`
          : "";
      const flight = s.type === "Flight" && item?.flight
        ? customerFlightSummary(item.flight, result?.tier?.cabin)
        : "";
      if (isBaliSample && !s.optional && item?.id === "air-bali-return" && item.flight?.returnIncluded &&
          doc.route?.startCity === "Bengaluru" && doc.route.endCity === "Bali airport") {
        doc.route = { ...doc.route, endCity: doc.route.startCity };
      }
      const publicDescription = safe(source.description);
      const description = s.type === "Stay" ? publicDescription.replace(/\b(four-star) sample (property|retreat)\b/gi, "$1 $2") : publicDescription;
      const flightCopy = flight && description !== item?.description && !description.startsWith("Sample return flight quotation")
        ? description
        : "";
      const commercialStay = commercial && s.type === "Stay" ? source.customerStay ?? s.customerStay : undefined;
      const customerStay = commercialStay ? {
        checkIn: commercialStay.checkIn,
        checkOut: commercialStay.checkOut,
        rooms: commercialStay.rooms,
        roomType: safe(commercialStay.roomType),
        mealPlan: customerMealPlan(safe(commercialStay.mealPlan)),
      } : undefined;
      return {
        ...s,
        title: variantB ? safe(s.title) || source.type : s.title,
        price: commercial ? 0 : lineAmount(p, source),
        pricePending: commercial ? Boolean(s.optional) : rateState(p, source) === "Unpriced",
        ...(travellerFeedback && { travellerFeedback }),
        description: [flight || description, flightCopy, roomText, participation, capacity]
          .filter(Boolean)
          .join(" "),
        ...(customerStay ? { customerStay } : (fromCard || request?.kind === "stay")
          ? { customerStay: request?.kind === "stay" && request.nights > 0
                ? {
                    checkIn: request.date,
                    checkOut: addDays(request.date, request.nights),
                    rooms: request.rooms,
                    roomType: variantB ? safe(pin?.roomType || "") : pin?.roomType || "",
                    mealPlan: variantB ? customerMealPlan(pin?.mealPlan) : pin?.mealPlan || "",
                  }
                : undefined }
          : s.type === "Stay" && selection
          ? {
              customerStay: {
                checkIn: dateAt(p.start, selection.startDay - 1),
                checkOut: dateAt(p.start, selection.endDay - 1),
                rooms: l.rooms.length,
                // A stay staff priced elsewhere (G / J rate cards, Price on request) keeps the room type and meal plan it saved.
                roomType: variantB ? safe(result?.tier?.name || source.customerStay?.roomType || "As quoted") : result?.tier?.name || source.customerStay?.roomType || "As quoted",
                mealPlan: variantB ? customerMealPlan(result?.tier?.mealPlan) || safe(source.customerStay?.mealPlan ?? "")
                  : result?.tier?.mealPlan || source.customerStay?.mealPlan || "As quoted",
              },
            }
          : {}),
      };
    }),
  }));
  if (v4RatesActive(p) || variantB) {
    for (const day of doc.days) {
      // The legacy renderer uses the shared Service type. The public payload omits staff-only keys.
      day.services = day.services.map(({ cost: _cost, internalNote: _internalNote, ...publicLine }) => publicLine as Service);
    }
  }
  const fixed = commercial ? commercial.state === "priced" : p.quotedPrice !== undefined && !p.pricing;
  const quote = commercial ? {
    base: commercial.preTaxTotal ?? 0, margin: 0, tax: commercial.customerTax ?? 0,
    total: commercial.sellingTotal ?? 0, complete: fixed,
  } : fixed ? { ...quoteBreakdown(prepared), complete: true } : quoteFor(p, tierId, variantB);
  if (v4RatesActive(p) || fixed || variantB) {
    const taxProposal = commercial ? {
      ...p, pricing: { marginMode: "overall" as const, marginPercent: 0, serviceMargins: {}, ...p.pricing, taxPercent: commercial.taxPercent },
    } : p;
    const presentation = commercial && isVariantP() ? { optionId: commercial.optionId, safe } : undefined;
    doc.priceBreakdown = customerPriceBreakdown(taxProposal, doc, l, quote, fixed, variantB, presentation, commercial?.tcsRate);
    if (variantB && doc.priceBreakdown?.families) {
      doc.priceBreakdown.families = doc.priceBreakdown.families.map((family) => ({ ...family, name: safe(family.name) || "Your family" }));
    }
  }
  doc.quotedPrice = quote.total;
  doc.customerQuote = {
    itinerary: quote.base + quote.margin,
    tax: quote.tax,
    total: quote.total,
  };
  if (v4RatesActive(p) && doc.priceBreakdown?.status === "ready") {
    const selling = new Map(doc.priceBreakdown.parts.flatMap(({ items }) => items.map(({ serviceId, total }) => [serviceId, total] as const)));
    const extras = new Map(doc.priceBreakdown.optional.map(({ serviceId, prices }) => [serviceId, prices]));
    for (const day of doc.days) {
      for (const line of day.services) {
        const optional = extras.get(line.id);
        line.price = commercial ? 0 : line.optional && optional?.length === 1 ? optional[0].amount : selling.get(line.id) ?? 0;
        if (commercial && isVariantP() && line.optional) line.pricePending = !optional?.length;
      }
    }
  }
  if (doc.priceBreakdown?.status === "pending" || (variantB && !doc.priceBreakdown)) {
    delete doc.quotedPrice;
    delete doc.customerQuote;
  }

  return v4RatesActive(p) || p.coverEditor
    ? coverDocument(doc, resolvedCover(coverSuggestions(doc, layout), p.coverEditor))
    : doc;
}

function customerMealPlan(value = "") {
  const plans: Record<string, string> = {
    BB: "Breakfast included", CP: "Breakfast included", MAP: "Breakfast and dinner included",
    HB: "Breakfast and dinner included", AP: "All meals included", FB: "All meals included",
    EP: "Room only", RO: "Room only", AI: "All-inclusive",
  };
  return plans[value.trim().toUpperCase()] ?? value;
}

function vendorNamesFor(p: OperationalProposal): string[] {
  const publicProperties = new Set(p.days.flatMap(({ services }) => services.filter(({ type }) => type === "Stay")
    .map(({ title }) => title.trim().toLowerCase())));
  const commercialSuppliers = isVariantO() ? Object.values(p.commercialOptions ?? {}).flatMap(({ lines }) =>
    Object.values(lines).flatMap(({ manual, rateCard }) => [manual?.supplier, rateCard?.supplier]
      .flatMap((name) => name && !publicProperties.has(name.trim().toLowerCase()) ? [name] : []))) : [];
  return [...new Set([
    ...v4VendorNames(p),
    ...readInventory().map(({ vendor }) => vendor),
    ...p.days.flatMap(({ services }) => services.flatMap(({ vendorName }) => vendorName?.trim() ? [vendorName] : [])),
    ...Object.values(p.l?.selections ?? {}).flatMap(({ manual }) => manual?.supplier?.trim() ? [manual.supplier] : []),
    ...commercialSuppliers,
  ].map((name) => name.trim()).filter(Boolean))];
}

export function customerCopyFor(p: OperationalProposal): (text: string) => string {
  const names = vendorNamesFor(p).sort((a, b) => b.length - a.length);
  const pattern = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const vendors = pattern ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "giu") : undefined;
  return (text) => {
    const copy = publicInventoryCopy(text);
    return vendors ? copy.replace(vendors, "").replace(/ {2,}/g, " ").trim() : copy;
  };
}

export function priceBreakdownFor(p: OperationalProposal, tierId?: string) {
  return customerTierDocument(p, tierId).priceBreakdown;
}

function scopePublishedCommercialOptions(p: OperationalProposal, optionIds: ReadonlySet<string>): OperationalProposal {
  const tiers = tiersOf(p).filter(({ id }) => optionIds.has(id));
  const hasExplicitOptions = Boolean(p.tiers?.length);
  const scoped = {
    ...p,
    tiers,
    recommendedTierId: tiers.find(({ id }) => id === p.recommendedTierId)?.id ?? tiers[0].id,
    commercialOptions: Object.fromEntries(Object.entries(p.commercialOptions ?? {}).filter(([id]) => optionIds.has(id))),
    days: p.days.map((day) => ({
      ...day,
      services: day.services.flatMap((service) => {
        if (!service.tierIds) return [service];
        if (!hasExplicitOptions) return [{ ...service, tierIds: undefined }];
        const tierIds = service.tierIds.filter((id) => optionIds.has(id));
        return tierIds.length ? [{ ...service, tierIds }] : [];
      }),
    })),
  };
  return reconcileCommercialOptions(pruneUnselectedServiceData(scoped));
}

function pruneUnselectedServiceData(p: OperationalProposal): OperationalProposal {
  const services = new Set(p.days.flatMap(({ services }) => services.map(({ id }) => id)));
  const keep = <T,>(rows: Record<string, T> | undefined) => rows &&
    Object.fromEntries(Object.entries(rows).filter(([id]) => services.has(id)));
  return {
    ...p,
    days: p.days.map((day) => ({
      ...day, plan: day.plan?.filter(({ serviceId }) => !serviceId || day.services.some(({ id }) => id === serviceId)),
    })),
    gStays: keep(p.gStays),
    jHotels: keep(p.jHotels),
    lBookings: keep(p.lBookings),
    ...(p.l && { l: { ...p.l, selections: keep(p.l.selections)! } }),
    ...(p.pricing && { pricing: { ...p.pricing, serviceMargins: keep(p.pricing.serviceMargins)! } }),
    ...(p.operations && { operations: {
      ...p.operations, facts: keep(p.operations.facts)!, rates: keep(p.operations.rates)!,
      costings: keep(p.operations.costings), rateQuotes: keep(p.operations.rateQuotes),
    } }),
  };
}

interface VersionCapture {
  id: string;
  created: string;
  brandKit: NonNullable<OperationalProposal["brandKit"]>;
}

export function freeze(p: OperationalProposal, customerLayout?: CustomerPreviewLayout, variantB = isVariantB(), capture?: VersionCapture): FrozenVersion {
  const issues = readiness(p, { variantB });
  if (issues.length) throw new Error(issues.join(" "));
  const now = capture ? new Date(capture.created) : new Date(),
    expires = new Date(now);
  const created = now.toISOString();
  if (capture) expires.setUTCDate(expires.getUTCDate() + operations(p).expiryDays);
  else expires.setDate(expires.getDate() + operations(p).expiryDays);
  const commercial = variantB && isVariantO();
  const offer = commercial ? scopePublishedCommercialOptions(p, new Set(shareableCommercialOptionIds(p))) : p;
  const source = !variantB && p.tiers?.length ? bookingProposalForTier(p, recommendedTierOf(p).id) : offer;
  const q = quoteFor(offer, undefined, variantB);
  const { versionDrafts, versionSequence, ...content } = commercial ? source : pricedProposal(source);
  const snapshot = structuredClone({ ...content, operations: { ...operations(content), versions: [] } });
  if (!commercial && !v4RatesActive(p)) delete snapshot.operations.rateQuotes;
  const used = new Set(
    source.days
      .flatMap((d) => d.services)
      .map((s) => details(source).selections[s.id]?.inventoryId),
  );
  return {
    id: capture?.id ?? uid(),
    number: operations(p).versions.length + 1,
    created,
    expires: expires.toISOString(),
    parentVersionId: operations(p).versions.at(-1)?.id,
    document: { ...customerDocument(offer, customerLayout, { variantB, today: created }), ...(customerLayout && { customerLayout, brandKit: capture?.brandKit ?? readBrandKit() }) },
    commercial: {
      proposal: snapshot,
      ...(commercial && { optionPricing: true as const }),
      ...(commercial && isVariantP() && { customerPricingVersion: isVariantQ() ? "ab" as const : "aa" as const }),
      supplierTotal: q.supplier,
      sellingTotal: q.total,
      customerTax: q.tax,
      ...(variantB && { tiers: Object.fromEntries(tiersOf(offer).map(({ id }) => {
        const quote = quoteFor(offer, id, variantB);
        return [id, { supplierTotal: quote.supplier, sellingTotal: quote.total, customerTax: quote.tax }];
      })) }),
      sourceCards: structuredClone(
        readInventory().filter((s) => used.has(s.id)),
      ),
      captured: created,
    },
  };
}

export const versionAvailable = (v: FrozenVersion) =>
  !v.supersededBy && base.versionAvailable(v);
export function versionFingerprint(v: FrozenVersion, includeWorkspace = false) {
  const snapshot = v.commercial?.proposal;
  const workspace = includeWorkspace && snapshot ? {
    ...snapshot,
    operations: { ...snapshot.operations, events: undefined },
  } : undefined;
  return JSON.stringify(
    {
      document: v.document,
      party: v.commercial?.proposal.l,
      supplierTotal: v.commercial?.supplierTotal,
      tiers: v.commercial?.tiers,
      sourceCards: v.commercial?.sourceCards,
      rateQuotes: v.commercial?.proposal.operations?.rateQuotes && Object.entries(
        v.commercial.proposal.operations.rateQuotes,
      ).flatMap(([id, quote]) => quote.mode === "manual" || quote.blocker || !quote.pin ? [] : [[id, quote.pin.result.pinned]]),
      pricing: v.commercial?.proposal.pricing,
      commercialOptions: v.commercial?.optionPricing ? v.commercial.proposal.commercialOptions : undefined,
      workspace,
    },
    (key, value) => (key === "updated" ? undefined : value),
  );
}
export function initialOperationalProposal(): OperationalProposal {
  const p = base.newOperationalProposal({
    ...({} as TravelQuery),
    id: "QRY-L-BALI",
    client: "Rahul Sharma",
    destination: "Bali, Indonesia",
    start: "2027-01-17",
    nights: 6,
    travelers: 4,
    kind: "Trip",
    budget: 450000,
    note: "Relaxed vegetarian family holiday. Private transfers, checked baggage; senior avoids climbing and rough journeys.",
  });
  p.title = "Bali Family Holiday — 6N/7D";
  p.editMode = "Advanced";
  p.children = 1;
  p.rooms = 2;
  p.cover = "";
  const travellers: Traveller[] = [
    {
      id: uid(),
      name: "Rahul Sharma",
      age: 38,
      category: "Adult",
      needs: "Vegetarian",
    },
    {
      id: uid(),
      name: "Priya Sharma",
      age: 36,
      category: "Adult",
      needs: "Vegetarian",
    },
    {
      id: uid(),
      name: "Rahul's mother",
      age: 62,
      category: "Adult",
      needs: "Easy access; no long climbs or rough journeys. Vegetarian.",
    },
    {
      id: uid(),
      name: "Aarav Sharma",
      age: 8,
      category: "Child",
      needs: "Proper bed. Vegetarian.",
    },
  ];
  const rooms = [
    {
      id: uid(),
      travellerIds: [travellers[0].id, travellers[1].id, travellers[3].id],
      childBeds: { [travellers[3].id]: "With bed" as const },
    },
    { id: uid(), travellerIds: [travellers[2].id], childBeds: {} },
  ];
  p.days = p.days.map((d, i) => ({
    ...d,
    location: i < 3 ? "Seminyak" : i < 6 ? "Ubud" : "Bali airport",
    title: [
      "Arrival in Bali",
      "South Bali sunset",
      "Seminyak leisure & Tanah Lot",
      "Seminyak to Ubud",
      "Ubud culture at an easy pace",
      "Family activity & free afternoon",
      "Departure to Bengaluru",
    ][i],
    description: [
      "Economy flight from Bengaluru, private airport transfer and hotel check-in. Free evening.",
      "Relaxed morning. Private Uluwatu visit and seated Kecak if suitable. Return to the hotel.",
      "Free morning and local exploration. Tanah Lot sunset from an easy-access viewpoint.",
      "Check out and transfer privately to Ubud. Check in, then a free evening.",
      "Rice terrace viewpoints, one cultural temple and a short market visit. Avoid difficult waterfall access.",
      "One child-friendly activity. Keep the whole afternoon free at the resort.",
      "Breakfast, check-out and private airport transfer. Economy return flight to Bengaluru.",
    ][i],
  }));
  const result = {
    ...p,
    l: {
      travellers,
      rooms,
      selections: {},
      budget: 450000,
      preferences:
        "Vegetarian; relaxed pace; two rooms; child with bed; senior easy access; all transfers private; 4 suitcases and hand luggage.",
      coverage: { flights: true, hotels: true, transfers: true },
    },
  };
  return {
    ...result,
    ...partyPatch(result, travellers, rooms),
    route: {
      startCity: "Bengaluru",
      endCity: "Bali airport",
      stops: [
        { id: uid(), city: "Seminyak", nights: 3 },
        { id: uid(), city: "Ubud", nights: 3 },
      ],
    },
  };
}
export function newOperationalProposal(
  query?: TravelQuery,
): OperationalProposal {
  const p = base.newOperationalProposal(query),
    party = (
      query as TravelQuery & {
        party?: { adults: number; childAges: number[]; rooms: number };
      }
    )?.party;
  const count = party?.adults ?? p.travelers,
    travellers: Traveller[] = Array.from({ length: count }, (_, i) => ({
      id: uid(),
      name: i === 0 ? p.client : "",
      age: 30,
      category: "Adult",
      needs: "",
    }));
  for (const age of party?.childAges || [])
    travellers.push({
      id: uid(),
      name: "",
      age,
      category: "Child",
      needs: "With bed",
    });
  const rooms: AssignedRoom[] = Array.from(
    { length: party?.rooms || 1 },
    () => ({ id: uid(), travellerIds: [], childBeds: {} }),
  );
  travellers.forEach((t, i) => {
    const room =
      rooms[
        t.category === "Child" || i < count - rooms.length + 1
          ? 0
          : Math.min(i - (count - rooms.length), rooms.length - 1)
      ];
    room.travellerIds.push(t.id);
    if (t.category === "Child") room.childBeds[t.id] = "With bed";
  });
  const next = {
    ...p,
    l: {
      travellers,
      rooms,
      selections: {},
      budget: query?.budget || 0,
      preferences: query?.note || "",
      coverage:
        modeFor(p) === "Simple"
          ? { flights: false, hotels: p.days.length > 1, transfers: false }
          : { flights: true, hotels: true, transfers: true },
    },
  };
  return { ...next, ...partyPatch(next, travellers, rooms) };
}
export function copyProposal(
  p: OperationalProposal,
  query?: TravelQuery,
  label?: string,
): OperationalProposal {
  const { versionDrafts, versionSequence, ...content } = p;
  const copied = base.copyProposal(content, query, label);
  return {
    ...copied,
    l: { ...details(p), selections: {} },
    ...partyPatch(
      { ...copied, l: details(p) },
      structuredClone(details(p).travellers),
      structuredClone(details(p).rooms),
    ),
  };
}
export function nameBaliSunita(traveller: Traveller): Traveller {
  const relationship = "Rahul's mother";
  const previousName = traveller.name === relationship;
  const previousNote = traveller.needs.startsWith(relationship + ".");
  if (!previousName && !previousNote) return traveller;
  return {
    ...traveller,
    name: previousName ? "Sunita Sharma" : traveller.name,
    relationship: traveller.relationship ?? relationship,
    needs: previousNote ? traveller.needs.slice(relationship.length + 1).trimStart() : traveller.needs,
  };
}

export function loadOperations(sampleSupply?: SupplyData, draftSnapshot?: string | null): {
  records: OperationalProposal[];
  recovered: boolean;
} {
  try {
    const storageKey = proposalWorkspaceStorageKey();
    const quarantineKey = storageKey === operationsStorageKey ? quarantineStorageKey : storageKey + ".unreadable";
    const raw = draftSnapshot === undefined ? localStorage.getItem(storageKey) : draftSnapshot;
    if (!raw) {
      const seed = initialOperationalProposal();
      const sample = sampleSupply ? applyV4BaliPlan({
        ...seed,
        cover: images.coast,
        pricing: { marginMode: "overall", marginPercent: 0, serviceMargins: {}, taxPercent: 5 },
        intro: "Start with three nights by the sea in Seminyak, then spend three in the green hills of Ubud. We’ve left time to enjoy the resorts between private outings.",
        inclusions: "Six nights with breakfast, return economy flights from Bengaluru, private transfers, Indonesia e-VOAs for all four travellers and the outings listed in your day plan.",
        exclusions: "Meals outside the day plan, travel insurance and personal expenses.",
        terms: "Confirm with Anjali to check availability and receive the deposit and cancellation terms.",
        operations: { ...operations(seed), owner: "Anjali Nair" },
      }, sampleSupply) : seed;
      const draft = isVariantAG() ? withStandardDemoOption(sample) : sample;
      return { records: withAcrossRajasthanFamilyTrip(withV5GFamilyTrip(withGExamples(withEdgeExamples([draft], sampleSupply)))), recovered: false };
    }
    const parsed: unknown = JSON.parse(raw);
    // One unreadable proposal used to lock every proposal read-only. Set it aside instead: it is copied, untouched,
    // to a quarantine key (never deleted) and the readable proposals load as normal.
    const rows: OperationalProposal[] | undefined = Array.isArray(parsed)
      ? parsed.filter((row): row is OperationalProposal => base.isOperationalProposal(row)) : undefined;
    if (Array.isArray(parsed) && rows && rows.length && rows.length < parsed.length) {
      const unreadable = parsed.filter((row) => !base.isOperationalProposal(row));
      try {
        const kept: unknown[] = JSON.parse(localStorage.getItem(quarantineKey) ?? "[]");
        const seen = new Set(kept.map((row) => JSON.stringify(row)));
        localStorage.setItem(quarantineKey, JSON.stringify([...kept, ...unreadable.filter((row) => !seen.has(JSON.stringify(row)))]));
        console.warn(`Set aside ${unreadable.length} unreadable saved proposal(s) in ${quarantineKey}:`,
          unreadable.map((row) => (row && typeof row === "object" && "title" in row ? (row as { title: unknown }).title : row)));
      } catch {
        // If the quarantine copy cannot be written, keep the old safe behaviour: everything read-only, nothing lost.
        return { records: [initialOperationalProposal()], recovered: true };
      }
    }
    if (rows?.length) {
      const available = isVariantB() ? rows.map((row) => {
        const sunita = row.queryId === "QRY-L-BALI" && row.l?.families?.find(({ id, name }) => id === "sunita" && name === "Sunita Sharma");
        if (!sunita || !row.l) return row;
        return { ...row, l: { ...row.l, travellers: row.l.travellers.map((traveller) =>
          traveller.id === sunita.payerTravellerId ? nameBaliSunita(traveller) : traveller) } };
      }) : rows;
      return { records: withAcrossRajasthanFamilyTrip(withV5GFamilyTrip(withGExamples(withEdgeExamples(available, sampleSupply)))), recovered: false };
    }
  } catch {
    /* Preserve corrupt storage. */
  }
  return { records: [initialOperationalProposal()], recovered: true };
}
export function createDraftBooking(
  p: OperationalProposal,
  v: FrozenVersion,
): DraftBooking {
  if (v.response?.status !== "Accepted" || !v.commercial)
    throw new Error(
      "Choose an accepted version with a complete commercial snapshot.",
    );
  const snapshot = structuredClone(v.commercial);
  const tierId = v.response.tierId;
  const tier = tierId && v.document.tiers?.find(({ id }) => id === tierId);
  const totals = tierId && snapshot.tiers && Object.hasOwn(snapshot.tiers, tierId) ? snapshot.tiers[tierId] : undefined;
  const matches = snapshot.tiers || v.document.tiers?.length
    ? !!tier && !!totals && tier.priceBreakdown.status === "ready" && totals.sellingTotal === tier.quote.total
    : snapshot.sellingTotal === v.document.quotedPrice;
  if (snapshot.proposal.id !== p.id || !matches)
    throw new Error(
      "Accepted snapshot does not reconcile. Do not create a booking.",
    );
  if (tierId && totals) {
    const commercial = snapshot.optionPricing ? commercialSummary(snapshot.proposal, tierId) : undefined;
    const scoped = bookingProposalForTier(snapshot.proposal, tierId);
    if (commercial) {
      if (commercial.state !== "priced" || commercial.supplierTotal !== totals.supplierTotal ||
        commercial.sellingTotal !== totals.sellingTotal || commercial.customerTax !== totals.customerTax)
        throw new Error("Accepted option costs do not reconcile with the booking snapshot.");
      const rows = new Map(commercial.services.map((row) => [row.service.id, row]));
      const days = scoped.days.map((day) => ({
        ...day, services: day.services.filter(({ optional }) => !optional).map((service) => ({
          ...service, price: 0, cost: rows.get(service.id)?.supplierCost ?? 0, pricePending: false,
        })),
      }));
      snapshot.proposal = reconcileCommercialOptions(pruneUnselectedServiceData({
        ...scoped, days, commercialOptions: { [tierId]: snapshot.proposal.commercialOptions![tierId] },
      }));
    } else {
      snapshot.proposal = scoped;
    }
    Object.assign(snapshot, totals);
    snapshot.tiers = { [tierId]: totals };
    if (snapshot.customerPricingVersion && tier) {
      snapshot.customerTerms = structuredClone(tier.customerTerms);
      snapshot.customerPayments = structuredClone(resolvePaymentPlan(tier.payments, {
        travelStart: v.document.start, acceptedAt: v.response.at,
      }));
    }
    const inventory = new Set(Object.values(details(snapshot.proposal).selections).map(({ inventoryId }) => inventoryId));
    snapshot.sourceCards = snapshot.sourceCards.filter(({ id }) => inventory.has(id));
  }
  const raw = localStorage.getItem(bookingStorageKey),
    entries: Record<string, DraftBooking> = raw ? JSON.parse(raw) : {};
  const key = v.id;
  if (entries[key]) return entries[key];
  const booking: DraftBooking = {
    id: `BK-${v.id}`,
    acceptedVersionId: v.id,
    proposalId: p.id,
    version: v.number,
    created: new Date().toISOString(),
    status: "Draft",
    snapshot,
  };
  localStorage.setItem(
    bookingStorageKey,
    JSON.stringify({ ...entries, [key]: booking }),
  );
  dispatchEvent(new Event("parya-l-bookings"));
  return booking;
}
const baliPlanImages = {
  "ubud-nature": "ubud-retreat.jpg",
  "culture-uluwatu": "uluwatu-cliff.jpg",
  "culture-tanah": "tanah-lot.jpg",
  "culture-ubud": "ubud-rice-terraces.jpg",
  "family-butterfly": "butterfly-garden.jpg",
};
const baliDayPhotos = [
  "journey/seminyak-sunset.jpg", "uluwatu-cliff.jpg", "tanah-lot.jpg", "journey/ubud-palace.jpg",
  "ubud-rice-terraces.jpg", "butterfly-garden.jpg", "journey/bali-pool.jpg",
];

export function applyV4BaliPlan(proposal: OperationalProposal, sampleSupply: SupplyData, variantB = isVariantB()) {
  const images = Object.fromEntries(Object.entries(baliPlanImages)
    .map(([id, image]) => [id, `${import.meta.env.BASE_URL}proposal-media/${image}`]));
  return applyBaliPlan(proposal, { sampleSupply, images, variantB });
}

export function applyBaliPlan(p: OperationalProposal, options?: { images?: Record<string, string>; sampleSupply?: SupplyData; variantB?: boolean }): OperationalProposal {
  const plan: [[number, string], ...Array<[number, string]>] = [
    [1, "sem-resort"],
    [1, "bali-airport-seminyak"],
    [1, "air-bali-return"],
    [2, "bali-south"],
    [2, "culture-uluwatu"],
    [3, "bali-tanah"],
    [3, "culture-tanah"],
    [4, "bali-interhotel"],
    [4, "ubud-nature"],
    [5, "bali-ubud"],
    [5, "culture-ubud"],
    [6, "bali-ubud"],
    [6, "family-butterfly"],
    [7, "bali-departure"],
  ];
  const needsRoute = p.days.length !== 7 || p.days[0]?.location !== "Seminyak" || p.days[3]?.location !== "Ubud";
  let next = structuredClone(p);
  const sampleSupply = p.queryId === "QRY-L-BALI" ? options?.sampleSupply : undefined;
  const variantB = options?.variantB ?? isVariantB();
  if (sampleSupply) {
    const sample = initialOperationalProposal();
    if (needsRoute) {
      const route = sample.route!;
      next = { ...next, ...applyProposalRoute(next, route, next.start) };
    }
    next.editMode = "Advanced";
    next.days = next.days.map((day, index) => ({
      ...day, title: day.title || sample.days[index]?.title || day.location,
      image: day.image || `${import.meta.env.BASE_URL}proposal-media/${baliDayPhotos[index]}`,
    }));
  } else if (needsRoute)
    throw new Error(
      "This plan needs seven days: Seminyak three nights and Ubud three nights. Set the route first.",
    );
  const offerings = inventoryOfferings();
  const newSampleLines: Service[] = [];
  for (const [day, id] of plan) {
    if (sampleSupply && day === 6 && id === "bali-ubud" && next.days[4].services.some(
      (line) => line.inventoryItemId === id && details(next).selections[line.id]?.endDay === 6,
    )) continue;
    const d = next.days[day - 1],
      offering = offerings.find((s) => s.inventoryItemId === id);
    if (!offering) throw new Error(`Vendor service ${id} is unavailable.`);
    if (!d.services.some((s) => s.inventoryItemId === id)) {
      const image = options?.images?.[id];
      const service = {
        ...offering,
        ...(image && { image }),
        ...(sampleSupply && variantB && id === "air-bali-return" && { time: "" }),
      };
      const serviceId = uid();
      next = { ...next, ...addInventoryLine(next, service, d.id, { serviceId }) };
      if (sampleSupply && variantB && day === 5 && id === "bali-ubud" &&
        !next.days[5].services.some(({ inventoryItemId }) => inventoryItemId === id)) {
        // One daily hire covers both Ubud outings at the same per-day rate.
        details(next).selections[serviceId].endDay = 6;
      }
      if (sampleSupply && (id === "air-bali-return" || id === "family-butterfly")) {
        const added = next.days[day - 1].services.find(({ id }) => id === serviceId);
        if (added) newSampleLines.push(added);
      }
    }
  }
  if (sampleSupply && !next.days.some(({ services }) => services.some(({ inventoryItemId }) => inventoryItemId === "indonesia-evoa"))) {
    const visa = supplyOfferings(sampleSupply).find(({ inventoryItemId }) => inventoryItemId === "indonesia-evoa");
    if (visa) {
      const serviceId = uid();
      next = { ...next, ...addInventoryLine(next, {
        ...visa, title: "Indonesia tourist e-VOA", time: "",
        description: "Visa application and handling for each traveller, arranged before your trip.",
      }, next.days[0].id, { preserveVendor: true, serviceId }) };
      const ops = operations(next);
      next.operations = { ...ops, rateQuotes: { ...ops.rateQuotes, [serviceId]: {
        options: { kind: "visa", nationality: "India", applicationCountry: "India" },
      } } };
    }
  }
  if (sampleSupply && newSampleLines.length) {
    const priced = activateV4Rates(reconcileV4Rates(next, sampleSupply, next.updated), sampleSupply);
    const trip = details(next);
    const selections = { ...trip.selections };
    // Two demo offerings have legacy sample quotes but intentionally incomplete V4 supply cards.
    // Keep their confirmed sample quotes on this proposal only, so the vendor-card blockers remain testable.
    for (const service of newSampleLines) {
      if (rateState(priced, service) !== "Unpriced" || !service.vendorName) continue;
      const selection = selections[service.id];
      const sampleQuote = selection && calculateRate(next, selection);
      if (!sampleQuote || sampleQuote.issues.length) continue;
      selections[service.id] = { ...selection, manual: {
        supplierNet: sampleQuote.supplierTotal, taxPercent: 0, selling: sampleQuote.sell,
        supplier: service.vendorName, serviceType: service.type, confirmed: true,
        reference: "Bali demo inventory quote", validUntil: dateAt(next.start, selection.endDay - 1),
      } };
    }
    next = { ...next, l: { ...trip, selections } };
  }
  if (sampleSupply && variantB) {
    next = baliOptions(next, sampleSupply, offerings);
  }
  return next;
}

function baliOptions(p: OperationalProposal, supply: SupplyData, offerings: Service[]): OperationalProposal {
  const l = details(p);
  const lead = l.travellers.find(({ name }) => name === p.client);
  const sunita = l.travellers.find(({ name }) => name === "Rahul's mother" || name === "Sunita Sharma");
  const sunitaRoom = sunita && l.rooms.find(({ travellerIds }) => travellerIds.length === 1 && travellerIds.includes(sunita.id));
  let next = p;
  if (!l.families?.length && lead && sunita && sunitaRoom) {
    next = { ...next, l: {
      ...l,
      families: [
        { id: "sharma", name: "Sharma family", payerTravellerId: lead.id },
        { id: "sunita", name: "Sunita Sharma", payerTravellerId: sunita.id },
      ],
      party: { adults: 3, children: 1, infants: 0 },
      billing: "per-family",
      travellers: l.travellers.map((traveller) => traveller.id === sunita.id
        ? { ...nameBaliSunita(traveller), familyId: "sunita" } : { ...traveller, familyId: "sharma" }),
      rooms: l.rooms.map((room) => ({ ...room, familyId: room.id === sunitaRoom.id ? "sunita" : "sharma" })),
    } };
  }
  if (next.tiers?.length) return next;
  next = {
    ...next,
    tiers: [
      { id: "comfort", name: "Comfort", note: "A relaxed family stay", schedule: structuredClone(defaultSchedule) },
      { id: "premium", name: "Premium", note: "Pool-view rooms by the sea and a valley-view retreat in Ubud", schedule: structuredClone(defaultSchedule) },
    ],
    recommendedTierId: "comfort",
  };
  for (const [from, to, roomTypeId] of [["sem-resort", "sem-resort", "premium"], ["ubud-nature", "valley-retreat", "deluxe"]]) {
    const service = next.days.flatMap(({ services }) => services).find(({ inventoryItemId }) => inventoryItemId === from);
    const offering = offerings.find(({ inventoryItemId }) => inventoryItemId === to);
    const item = readInventory().find(({ id }) => id === to);
    if (!service || !offering || !item) continue;
    const fork = forkService(next, service.id, "premium");
    const id = fork.service.id;
    const replacement = { ...fork.service, ...offering, id, tierIds: fork.service.tierIds, tierGroup: fork.service.tierGroup };
    const details = fork.proposal.l!;
    const ops = operations(fork.proposal);
    next = {
      ...fork.proposal,
      days: fork.proposal.days.map((day) => ({ ...day, services: day.services.map((line) => line.id === id ? replacement : line) })),
      l: { ...details, selections: { ...details.selections, [id]: {
        ...details.selections[id], inventoryId: to, cardId: item.rateCard.id, cardVersion: item.rateCard.version, tierId: roomTypeId,
      } } },
      operations: { ...ops, rateQuotes: { ...ops.rateQuotes, [id]: {
        options: { kind: "stay", roomTypeId },
      } } },
    };
  }
  return reconcileV4Rates(next, supply, next.updated);
}
