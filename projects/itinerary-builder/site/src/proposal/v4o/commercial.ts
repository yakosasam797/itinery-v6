import { addDays, daysBetween, isCivilDate } from "../../supply/dates";
import type { ProposalOptions, QuoteRequest, QuoteResult, RateCard, SupplyData } from "../../supply";
import { gCards } from "../../vendors/g-hotels";
import { quoteBreakdown } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { routeLocations } from "../proposal-route-model";
import { applicableV4Cards, resolveV4Rate, v4RateBlockers, v4SupplyFor, type V4RateQuote } from "../v4-rate-quotes";
import { daysForTier, isOptionArrangement, recommendedTierOf, tiersOf } from "../v4b/tiers-model";
import { mealPlanNames, resolveOffer, type CandidateOffer, type MealPlanCode } from "../v4g";
import { toStayRequirement } from "../v4g-ui/requirement";
import { roomsDraft } from "../v4j/add-hotel";
import { cardHotel } from "../v4j/hotel-directory";
import { today } from "../v4j/hotel-status";
import type { StoredDetailedSelling } from "../v4p/detailed";
import { stayChargesTotal, type StaySupplierCharge } from "../v4q/supplier-stay-charges";
import { sellingGroup } from "../v4q/selling-groups";
import { isRouteFirst, isVariantAK, isVariantAL, isVariantQ, isVariantR, isVariantS, isVariantT } from "../variant";
import { proposalTcsRate } from "../package-tax";
import { calculateTransportCost, transportQuoteDraft, transportVehicleError, type TransportQuote } from "../v4s/transport-cost";
import { matchQuotedRooms, stayRoomRateKeys } from "./room-rate-coverage";
import { activityBands, activityParty, activityQuoteNeedsReview, activityRateTotal, type ActivityRateLines } from "../route-first/activity-pricing";

export type CommercialSource = "rate-card" | "manual";

export const illustrativeQuoteNote = "Illustrative supplier cost for this demo. The supplied proposal contains customer prices only.";

export interface CommercialManualQuote {
  supplier: string;
  amount: number;
  currency: string;
  origin?: "agency-data" | "vendor-quote";
  note?: string;
  reference?: string;
  validUntil?: string;
  illustrative?: true;
  /** Agency-confirmed INR equivalent of a foreign quote. The original amount remains intact. */
  amountInINR?: number;
  /** Private quote lines for a stay calculated from the supplier's rates. */
  stayCharges?: StaySupplierCharge[];
  /** Private uniform activity rate used on the supplier worksheet. */
  perGuest?: { quantity: number; rate: number };
  /** Private activity supplier rates by the trip's traveller categories. */
  perTraveller?: ActivityRateLines;
  /** Private requirements and rates for an entered transport quote. */
  transport?: TransportQuote;
  /** The other transfer whose supplier cost includes this leg. */
  coveredByServiceId?: string;
  /** The original bundled scopes, excluding rates and other price inputs. */
  bundleScope?: { hire: string; leg: string };
}

export function isIllustrativeQuote(quote?: CommercialManualQuote) {
  return Boolean(quote?.illustrative || (quote?.supplier === "Sample supplier" && quote.note === illustrativeQuoteNote));
}

export interface CommercialRateQuote {
  supplier: string;
  cardId: string;
  cardName: string;
  revision: number;
  amount: number;
  currency: string;
  lines: { label: string; season?: string; date?: string; amount?: number | null }[];
  signature: string;
  request?: QuoteRequest;
  result?: QuoteResult;
  hotelOffer?: CandidateOffer;
}

export type CommercialPrice = { taxPercent?: number; tcsPercent?: number } & (
  | { mode: "package"; amount: number; gstBasis?: "inclusive" | "exclusive" }
  | { mode: "markup"; markupPercent: number; flatMarkup?: number; serviceFee?: number; discount?: number; adjustment?: number }
);

interface CommercialLine {
  /** A fork retaining the same service inputs keeps a valid quote. */
  signature: string;
  /** Lets staff reuse rates after a party change without retaining prices for a different activity. */
  activitySignature?: string;
  source: CommercialSource;
  manual?: CommercialManualQuote;
  rateCard?: CommercialRateQuote;
}

export interface CommercialOption {
  lines: Record<string, CommercialLine>;
  price?: CommercialPrice;
  presentation?: StoredDetailedSelling;
}

export interface CommercialServiceRow {
  service: Service;
  dayIndex: number;
  required: boolean;
  source: CommercialSource | null;
  supplier: string;
  supplierCost: number | null;
  quoteExpired?: boolean;
  incompleteRoomRates?: true;
  missingTransportCoverage?: true;
  activityNeedsReview?: true;
  manual?: CommercialManualQuote;
  rateCard?: CommercialRateQuote;
}

const normalize = (value?: string) => (value ?? "").normalize("NFKC").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const cents = (amount: number) => Math.round(amount * 100) / 100;
const validMoney = (value: number) => value >= 0 && Number.isSafeInteger(Math.round(value * 100));
const validPercent = (value: number) => Number.isFinite(value) && value >= 0 && value <= 100;
const inr = "INR";

function own<T>(record: Record<string, T> | undefined, id: string): T | undefined {
  return record && Object.hasOwn(record, id) ? record[id] : undefined;
}

function placeOf(p: OperationalProposal, serviceId: string) {
  for (const [dayIndex, day] of p.days.entries()) {
    const service = day.services.find(({ id }) => id === serviceId);
    if (service) return { service, day, dayIndex };
  }
}

function serviceSignature(p: OperationalProposal, service: Service, dayIndex: number, ignoreActivityGuests = false) {
  const { id, type, title, time, vendorId, vendorName, inventoryItemId, customerStay, vehicle, transportMode, transportRoute } = service;
  const selection = p.l?.selections[id];
  const facts = p.operations?.facts[id];
  const options = p.operations?.rateQuotes?.[id]?.options;
  const stay = options?.kind === "stay" ? options : undefined;
  const isStay = type === "Stay";
  const rooms = isStay ? p.l?.rooms.filter(({ id: room }) => !stay?.roomIds || stay.roomIds.includes(room)) : undefined;
  const peopleScope = stay?.roomPlan?.flatMap(({ travellerIds }) => travellerIds)
    ?? (stay?.roomIds ? rooms?.flatMap(({ travellerIds }) => travellerIds) : undefined)
    ?? (options?.kind === "activity" ? options.participantIds : undefined)
    ?? selection?.participantIds;
  const travellers = p.l?.travellers.filter(({ id: person }) => !peopleScope?.length || peopleScope.includes(person));
  const people = travellers?.length
    ? type === "Transfer" ? travellers.length
      : travellers.map(({ category, age, needs, id: person }) => [person, category, age, isStay && /proper bed|extra bed/i.test(needs)])
    : [p.travelers, p.children, p.infants];
  const span = (duration?: { startDay: number; endDay: number }) =>
    duration ? [addDays(p.start, duration.startDay - 1), addDays(p.start, duration.endDay - 1)] : undefined;
  const route = p.requestedRoute ?? p.route;
  const routeLocation = p.routeDayAuthoring === "manual" && route && (isStay || ["Transfer", "Flight", "Train", "Ferry"].includes(type))
    ? routeLocations(route)[dayIndex] : undefined;
  return JSON.stringify({
    type, title: normalize(transportMode ? undefined : title),
    ...(transportMode && { transportMode, transportRoute: normalize(transportRoute) }),
    vendorId, vendorName: normalize(vendorName), inventoryItemId,
    date: addDays(p.start, dayIndex), location: normalize(routeLocation ?? p.days[dayIndex]?.location),
    time: isStay ? undefined : time, flight: type === "Flight" ? service.description.trim() : undefined,
    stay: customerStay, hotel: p.jHotels?.[id]?.hotelKey, vehicle,
    selection: selection && [span(selection), selection.tierId, selection.vehicles, selection.bags, selection.handBags, isStay ? selection.childBeds : undefined],
    facts: facts && [span(facts), facts.quantity, facts.basis, facts.roomType, facts.mealPlan, facts.pickup, facts.dropoff],
    options: ignoreActivityGuests && options?.kind === "activity" ? { ...options, participantIds: undefined } : options,
    people: ignoreActivityGuests ? undefined : people,
    rooms: isStay && !stay?.roomPlan ? {
      allocation: rooms?.length
        ? rooms.map(({ id, travellerIds, childBeds, beds }) => [id, travellerIds, childBeds, beds])
        : p.operations?.rooms,
      count: stay?.roomIds ? rooms?.length : p.rooms,
      planned: p.lRoomsPlanned,
    } : undefined,
  });
}

function currentCommercialLine(p: OperationalProposal, service: Service, dayIndex: number, saved?: CommercialLine) {
  if (!saved) return undefined;
  if (saved.signature === serviceSignature(p, service, dayIndex)) return saved;
  if (saved.source === "manual" && saved.manual?.perTraveller
    && saved.activitySignature === serviceSignature(p, service, dayIndex, true)) return saved;
}

function commercialLineFor(p: OperationalProposal, optionId: string, service: Service, dayIndex: number) {
  const lineFor = (id: string) => currentCommercialLine(p, service, dayIndex, own(own(p.commercialOptions, id)?.lines, service.id));
  if (!isVariantAL() || isOptionArrangement(service)) return lineFor(optionId);

  // Older drafts can have saved a shared supplier rate in just one option.
  const candidates = [recommendedTierOf(p).id, ...tiersOf(p).map(({ id }) => id), ...Object.keys(p.commercialOptions ?? {})];
  for (const id of new Set(candidates)) {
    const line = lineFor(id);
    if (line) return line;
  }
}

export function commercialServiceSignature(p: OperationalProposal, serviceId: string): string | undefined {
  const placed = placeOf(p, serviceId);
  return placed && serviceSignature(p, placed.service, placed.dayIndex);
}

export function commercialSellingSignature(p: OperationalProposal, serviceId: string): string | undefined {
  const placed = placeOf(p, serviceId);
  return placed && sellingSignature(p, placed.service, placed.dayIndex);
}

function sellingSignature(p: OperationalProposal, service: Service, dayIndex: number) {
  const selected = p.l?.selections[service.id]?.participantIds;
  const people = p.l?.travellers.map(({ id }) => id)
    .filter((id) => !selected?.length || selected.includes(id)).sort();
  return JSON.stringify([serviceSignature(p, service, dayIndex), Boolean(service.optional), people]);
}

function pricedAmount(cost: CommercialManualQuote | CommercialRateQuote | undefined): number | null {
  if (!cost) return null;
  if (cost.currency === inr) return cost.amount;
  return "amountInINR" in cost ? cost.amountInINR ?? null : null;
}

function computePrice(p: OperationalProposal, price: CommercialPrice, cost: number, taxPercent: number) {
  if (price.mode === "package") {
    const amount = Math.round(price.amount);
    if (amount < 1 || !Number.isSafeInteger(amount)) return undefined;
    if (price.gstBasis === "exclusive") {
      const customerTax = Math.round(amount * taxPercent / 100);
      const sellingTotal = amount + customerTax;
      if (!Number.isSafeInteger(sellingTotal)) return undefined;
      return { preTaxTotal: amount, customerTax, sellingTotal };
    }
    // Previously saved package amounts include GST.
    const sellingTotal = amount;
    const preTaxTotal = Math.round(sellingTotal / (1 + taxPercent / 100));
    return { preTaxTotal, customerTax: sellingTotal - preTaxTotal, sellingTotal };
  }
  const { margin } = quoteBreakdown({
    ...p,
    quotedPrice: cost,
    pricing: { marginMode: "overall", marginPercent: price.markupPercent, serviceMargins: {}, taxPercent: 0 },
  });
  const preTaxTotal = Math.round(cost + margin + (price.flatMarkup ?? 0) + (price.serviceFee ?? 0) + (price.adjustment ?? 0) - (price.discount ?? 0));
  if (preTaxTotal < 0 || !Number.isSafeInteger(preTaxTotal)) return undefined;
  const { tax: customerTax } = quoteBreakdown({
    ...p,
    quotedPrice: preTaxTotal,
    pricing: { marginMode: "overall", marginPercent: 0, serviceMargins: {}, taxPercent },
  });
  const sellingTotal = preTaxTotal + customerTax;
  return sellingTotal > 0 && Number.isSafeInteger(sellingTotal) ? { preTaxTotal, customerTax, sellingTotal } : undefined;
}

function transportScope(quote?: CommercialManualQuote): string | undefined {
  if (!quote?.transport) return undefined;
  const { purpose, pickup, dropoff, vehicle, pricing } = quote.transport;
  const days = pricing.kind === "outstation" || pricing.kind === "daily" ? pricing.days : undefined;
  return JSON.stringify([
    normalize(quote.supplier), purpose, normalize(pickup), normalize(dropoff), days,
    normalize(vehicle.model), vehicle.exactModel, vehicle.count, vehicle.seatsPerVehicle, vehicle.bagsPerVehicle,
    vehicle.checkedBags, vehicle.handBags,
  ]);
}

function reviewTransportCoverage(services: CommercialServiceRow[], optionId: string): CommercialServiceRow[] {
  return services.map((row) => {
    const { service, supplierCost, manual } = row;
    const parentId = manual?.coveredByServiceId;
    if (service.type !== "Transfer" || supplierCost !== 0 || !parentId) return row;

    const parent = services.find(({ required, service: candidate }) =>
      required && candidate.id === parentId && candidate.type === "Transfer");
    const group = parent?.service.sellingPackage;
    // A copied option carries these same supplier services before it has its own selling presentation.
    const coversLeg = parent && parent.supplierCost !== null && manual.bundleScope
      && manual.bundleScope.hire === transportScope(parent.manual) && manual.bundleScope.leg === transportScope(manual)
      && group?.sourceTitle === parent.service.title
      && sellingGroup(service, optionId)?.coveredBy === parentId
      && Object.values(group?.display ?? {}).some(({ coveredIds }) => coveredIds?.includes(service.id));
    return coversLeg ? row : { ...row, supplierCost: null, missingTransportCoverage: true };
  });
}

export function commercialSummary(p: OperationalProposal, requestedOption?: string) {
  const r = isVariantR();
  const checkRoomRates = isVariantAK();
  const manualOnly = r && !isRouteFirst();
  const currentDate = r ? today() : "";
  const optionId = tiersOf(p).find(({ id }) => id === requestedOption)?.id ?? recommendedTierOf(p).id;
  const option = own(p.commercialOptions, optionId);
  const quoted: CommercialServiceRow[] = daysForTier(p, optionId).flatMap((day, dayIndex) => day.services.map((service) => {
    const line = commercialLineFor(p, optionId, service, dayIndex);
    const source = manualOnly && line?.source === "rate-card"
      ? line.manual && !isIllustrativeQuote(line.manual) ? "manual" : null
      : line?.source ?? null;
    const quote = source === "manual" ? line?.manual : source === "rate-card" ? line?.rateCard : undefined;
    const quoteExpired = r && source === "manual" && Boolean(line?.manual?.validUntil && line.manual.validUntil < currentDate);
    const activityNeedsReview = source === "manual" && line?.manual?.perTraveller
      && activityQuoteNeedsReview(line.manual, activityParty(p, service.id));
    const incompleteRoomRates = checkRoomRates && source === "manual" && !isIllustrativeQuote(line?.manual) && Boolean(line?.manual?.stayCharges
      && missingRoomRates(p, service, line.manual.stayCharges));
    return {
      service, dayIndex, required: !service.optional, source,
      supplierCost: quoteExpired || incompleteRoomRates || activityNeedsReview || source === null ? null : pricedAmount(quote),
      ...(quoteExpired && { quoteExpired }),
      ...(incompleteRoomRates && { incompleteRoomRates: true as const }),
      ...(activityNeedsReview && { activityNeedsReview: true as const }),
      supplier: quote?.supplier ?? service.vendorName ?? "", manual: line?.manual, rateCard: line?.rateCard,
    };
  }));
  const services = isVariantT() ? reviewTransportCoverage(quoted, optionId) : quoted;
  const requiredLines = services.filter(({ required }) => required);
  const costedLines = requiredLines.filter(({ supplierCost }) => supplierCost !== null);
  const required = requiredLines.length;
  const costed = costedLines.length;
  const missing = required - costed;
  const supplierTotal = cents(costedLines.reduce((sum, { supplierCost }) => sum + supplierCost!, 0));
  const price = option?.price ?? null;
  const configuredTax = price?.taxPercent ?? p.pricing?.taxPercent ?? 0;
  const taxPercent = validPercent(configuredTax) ? configuredTax : 0;
  const component = ({ service }: CommercialServiceRow) => service.type === "Flight" ? "travel"
    : service.type === "Stay" ? "accommodation" : "related";
  const packageHasServices = requiredLines.some(({ service }) => service.type !== "Flight" && service.type !== "Visa");
  const eligibleForDefaultTcs = r
    ? p.requirements?.destinationType !== "Domestic" && new Set(requiredLines.map(component)).size >= 2
    : packageHasServices || !p.kind || p.kind === "Trip";
  const defaultTcsRate = proposalTcsRate(p, eligibleForDefaultTcs);
  const configuredTcs = price?.tcsPercent ?? defaultTcsRate;
  const tcsRate = validPercent(configuredTcs) ? configuredTcs : 0;
  const totals = price && required > 0 && !missing ? computePrice(p, price, supplierTotal, taxPercent) : undefined;
  return {
    optionId, services, costed, required, missing, supplierTotal, price, taxPercent, tcsRate, defaultTcsRate, currency: inr,
    state: totals ? "priced" as const : costed ? "partial" as const : "not-priced" as const,
    sellingTotal: totals?.sellingTotal ?? null,
    preTaxTotal: totals?.preTaxTotal ?? null,
    customerTax: totals?.customerTax ?? null,
    margin: totals ? cents(totals.preTaxTotal - supplierTotal) : null,
  };
}

function checkLine(p: OperationalProposal, optionId: string, serviceId: string) {
  if (!tiersOf(p).some(({ id }) => id === optionId) || !daysForTier(p, optionId).some((day) => day.services.some(({ id }) => id === serviceId)))
    throw new Error("Choose a service in this proposal option.");
  const signature = commercialServiceSignature(p, serviceId)!;
  const placement = placeOf(p, serviceId)!;
  const saved = commercialLineFor(p, optionId, placement.service, placement.dayIndex);
  return { signature, old: saved?.signature === signature ? saved : undefined };
}

function commercialLineOptions(p: OperationalProposal, optionId: string, serviceId: string): string[] {
  const service = isVariantAL() ? placeOf(p, serviceId)?.service : undefined;
  return service && !isOptionArrangement(service) ? tiersOf(p).map(({ id }) => id) : [optionId];
}

function setLine(p: OperationalProposal, optionId: string, serviceId: string, line: CommercialLine): Partial<OperationalProposal> {
  const commercialOptions = { ...p.commercialOptions };
  for (const id of commercialLineOptions(p, optionId, serviceId)) {
    const option = own(p.commercialOptions, id);
    commercialOptions[id] = { ...option, lines: { ...option?.lines, [serviceId]: line } };
  }
  return { commercialOptions };
}

export function setCommercialRate(p: OperationalProposal, optionId: string, serviceId: string, quote: CommercialRateQuote) {
  if (isVariantR() && !isRouteFirst()) throw new Error("Enter a supplier quote in Costing.");
  const { signature, old } = checkLine(p, optionId, serviceId);
  if (quote.signature !== signature) throw new Error("The service has changed. Resolve the rate again.");
  if (!validMoney(quote.amount)) throw new Error("The rate card returned an invalid amount.");
  return setLine(p, optionId, serviceId, { ...old, signature, source: "rate-card", rateCard: structuredClone(quote) });
}

export function setCommercialManual(p: OperationalProposal, optionId: string, serviceId: string, quote: CommercialManualQuote) {
  const { signature, old } = checkLine(p, optionId, serviceId);
  const origin = quote.origin;
  const supplierOptional = isVariantS();
  const supplier = quote.supplier.trim() || (!supplierOptional && origin === "agency-data" ? "Agency data" : "");
  const currency = quote.currency.trim().toUpperCase();
  const validUntil = quote.validUntil?.trim();
  if (!supplier && !supplierOptional) throw new Error("Enter the supplier's name.");
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Enter a three-letter currency code.");
  if (validUntil && !isCivilDate(validUntil)) throw new Error("Enter a valid quote expiry date.");
  if (!validMoney(quote.amount) || (quote.amountInINR !== undefined && !validMoney(quote.amountInINR)))
    throw new Error("Enter a valid supplier amount of zero or more.");
  const placement = placeOf(p, serviceId);
  const service = placement?.service;
  const stay = service?.customerStay;
  const stayCharges = quote.stayCharges?.map(({ label, basis, quantity, rate, kind }) => ({
    label: label.trim(), basis, quantity, rate: cents(rate),
    ...((kind === "meal-supplement" || kind === "guest-supplement") && { kind }),
  }));
  if (stayCharges && (!stay || stayChargesTotal(stayCharges, daysBetween(stay.checkIn, stay.checkOut)) !== cents(quote.amount)))
    throw new Error("Review the stay rates. Every charge must be valid and match the supplier total.");
  // Older demo snapshots seed illustrative charges before they apply the current room plan.
  if (isVariantAK() && service && stayCharges && !isIllustrativeQuote(quote) && missingRoomRates(p, service, stayCharges))
    throw new Error("Enter a supplier rate for each assigned room or use All-in total.");
  const perGuest = quote.perGuest;
  if (perGuest && (!service || !["Experience", "Place"].includes(service.type)
    || !Number.isSafeInteger(perGuest.quantity) || perGuest.quantity < 1 || !validMoney(perGuest.rate)
    || Math.round(perGuest.rate * 100) * perGuest.quantity !== Math.round(quote.amount * 100)))
    throw new Error("Review the guest rate and quantity. They must match the supplier total.");
  const perTraveller = quote.perTraveller;
  if (perTraveller && (perGuest || service?.type !== "Experience"
    || activityRateTotal(perTraveller, activityParty(p, serviceId)) !== cents(quote.amount)))
    throw new Error("Review the traveller rates and quantities. They must match the supplier total.");
  const travellerRates: ActivityRateLines = {};
  if (perTraveller) for (const { key } of activityBands) {
    const line = perTraveller[key];
    if (line) travellerRates[key] = { quantity: line.quantity, rate: cents(line.rate) };
  }
  const mixed = service?.type === "Transfer" && Boolean(service.vehicle?.fleet?.length);
  if (mixed && quote.transport && quote.transport.pricing.kind !== "total")
    throw new Error("Enter the all-in total for the selected vehicles.");
  const transport = mixed && service ? transportQuoteDraft(p, service, quote.transport) : quote.transport;
  const coveredByServiceId = isVariantT() && service?.type === "Transfer" && quote.amount === 0
    ? quote.coveredByServiceId : undefined;
  const coveringHire = coveredByServiceId ? own(own(p.commercialOptions, optionId)?.lines, coveredByServiceId) : undefined;
  const previousScope = old?.manual?.coveredByServiceId === coveredByServiceId ? old?.manual?.bundleScope : undefined;
  const hireScope = transportScope(coveringHire?.manual);
  const legScope = coveredByServiceId ? transportScope({ ...quote, transport }) : undefined;
  const bundleScope = coveredByServiceId && (previousScope ?? (hireScope && legScope ? { hire: hireScope, leg: legScope } : undefined));
  if (transport) {
    if (service?.type !== "Transfer") throw new Error("Choose a transport service.");
    const issue = transportVehicleError(transport.vehicle);
    if (issue) throw new Error(issue);
    if (transport.pricing.kind !== "total" && calculateTransportCost(transport) !== cents(quote.amount))
      throw new Error("Review the transport rates. The charges must match the supplier total.");
  }
  const manual = {
    supplier, currency, amount: cents(quote.amount), note: quote.note?.trim() || undefined,
    ...(origin && { origin }),
    ...(quote.reference?.trim() && { reference: quote.reference.trim() }),
    ...(validUntil && { validUntil }),
    amountInINR: currency !== inr && quote.amountInINR !== undefined ? cents(quote.amountInINR) : undefined,
    ...(stayCharges && { stayCharges }),
    ...(perGuest && { perGuest: { ...perGuest, rate: cents(perGuest.rate) } }),
    ...(perTraveller && { perTraveller: travellerRates }),
    ...(transport && { transport: structuredClone(transport) }),
    ...(coveredByServiceId && { coveredByServiceId }),
    ...(bundleScope && { bundleScope }),
    ...(isIllustrativeQuote(quote) && { illustrative: true as const }),
  };
  const activitySignature = perTraveller && placement ? serviceSignature(p, placement.service, placement.dayIndex, true) : undefined;
  return setLine(p, optionId, serviceId, { ...old, signature, activitySignature, source: "manual", manual });
}

function missingRoomRates(p: OperationalProposal, service: Service, charges: StaySupplierCharge[]) {
  const rooms = stayRoomRateKeys(p, service);
  return rooms.length > 0 && matchQuotedRooms(rooms, charges).size < rooms.length;
}

export function clearCommercialQuote(p: OperationalProposal, optionId: string, serviceId: string): Partial<OperationalProposal> {
  const commercialOptions = { ...p.commercialOptions };
  let changed = false;
  for (const id of commercialLineOptions(p, optionId, serviceId)) {
    const option = own(p.commercialOptions, id);
    if (!option || !Object.hasOwn(option.lines, serviceId)) continue;
    const { [serviceId]: _removed, ...lines } = option.lines;
    commercialOptions[id] = { ...option, lines };
    changed = true;
  }
  return changed ? { commercialOptions } : {};
}

export function withJourneyVisitQuote(p: OperationalProposal, serviceId: string, quote: CommercialManualQuote | null) {
  const service = placeOf(p, serviceId)?.service;
  if (service?.type !== "Place" && service?.type !== "Experience") throw new Error("Choose a place or activity.");
  if (isVariantAL()) {
    const { id } = recommendedTierOf(p);
    return { ...p, ...(quote ? setCommercialManual(p, id, serviceId, quote) : clearCommercialQuote(p, id, serviceId)) };
  }
  return tiersOf(p).reduce((next, { id }) => {
    if (service.tierIds && !service.tierIds.includes(id)) return next;
    const patch = quote ? setCommercialManual(next, id, serviceId, quote) : clearCommercialQuote(next, id, serviceId);
    return { ...next, ...patch };
  }, p);
}

export function selectCommercialSource(p: OperationalProposal, optionId: string, serviceId: string, source: CommercialSource) {
  if (isVariantR() && !isRouteFirst() && source === "rate-card") throw new Error("Enter a supplier quote in Costing.");
  const { old } = checkLine(p, optionId, serviceId);
  if (!old || !(source === "manual" ? old.manual : old.rateCard)) throw new Error("Save this price source first.");
  return setLine(p, optionId, serviceId, { ...old, source });
}

export function setCommercialPrice(p: OperationalProposal, optionId: string, price: CommercialPrice | null): Partial<OperationalProposal> {
  if (!tiersOf(p).some(({ id }) => id === optionId)) throw new Error("Choose a proposal option.");
  const option = own(p.commercialOptions, optionId);
  if (price) {
    const summary = commercialSummary(p, optionId);
    if (!summary.required || summary.missing) throw new Error("Complete supplier costing before setting the customer price.");
    const tax = price.taxPercent ?? p.pricing?.taxPercent ?? 0;
    if (!validPercent(tax)) throw new Error("Enter GST from 0 to 100%.");
    if (price.tcsPercent !== undefined && !validPercent(price.tcsPercent)) throw new Error("Enter TCS from 0 to 100%.");
    if (price.mode === "package" && (!validMoney(price.amount) || Math.round(price.amount) < 1))
      throw new Error("Enter a package price of at least ₹1.");
    if (price.mode === "markup" && (!validPercent(price.markupPercent)
      || (price.flatMarkup !== undefined && (price.markupPercent !== 0 || !validMoney(price.flatMarkup)))
      || !validMoney(price.serviceFee ?? 0) || !validMoney(price.discount ?? 0) || !validMoney(Math.abs(price.adjustment ?? 0))))
      throw new Error("Enter a markup from 0 to 100% and valid amounts for fees, discounts and adjustments.");
    if (!computePrice(p, price, summary.supplierTotal, tax)) throw new Error("The resulting customer price must be at least ₹1.");
  }
  const saved = price?.mode === "package" ? { ...price, amount: Math.round(price.amount) } : price;
  return { commercialOptions: { ...p.commercialOptions, [optionId]: { lines: {}, ...option, price: saved ?? undefined } } };
}

export function copyCommercialOption(old: OperationalProposal, next: OperationalProposal, from: string, to: string): OperationalProposal {
  const source = own(old.commercialOptions, from);
  const lines = Object.fromEntries(daysForTier(next, to).flatMap((day, dayIndex) => day.services.flatMap((service) => {
    const line = own(source?.lines, service.id);
    return line && line.signature === serviceSignature(next, service, dayIndex) ? [[service.id, structuredClone(line)]] : [];
  })));
  // Supplier costs carry as a starting point. The new option sets its own customer price.
  const presentation = source?.presentation && structuredClone(source.presentation);
  return { ...next, commercialOptions: { ...next.commercialOptions, [to]: { lines, ...(presentation && { presentation }) } } };
}

export function moveCommercialLine(p: OperationalProposal, optionId: string, fromId: string, toId: string): OperationalProposal {
  const option = own(p.commercialOptions, optionId);
  const line = own(option?.lines, fromId);
  if (!option || fromId === toId) return p;
  const { [fromId]: _removed, ...lines } = option.lines;
  const review = option.presentation;
  const charge = own(review?.charges, fromId);
  const signature = own(review?.signatures, fromId);
  const presentation = review && charge && signature ? (() => {
    const { [fromId]: _charge, ...charges } = review.charges;
    const { [fromId]: _signature, ...signatures } = review.signatures;
    return { ...review, charges: { ...charges, [toId]: charge }, signatures: { ...signatures, [toId]: signature } };
  })() : review;
  return { ...p, commercialOptions: { ...p.commercialOptions, [optionId]: {
    ...option, lines: { ...lines, ...(line && { [toId]: line }) }, ...(presentation && { presentation }),
  } } };
}

/** Remove ledger lines when their service goes away or its commercial inputs change. */
export function reconcileCommercialOptions(p: OperationalProposal): OperationalProposal {
  if (!p.commercialOptions) return p;
  let changed = false;
  const options = Object.fromEntries(tiersOf(p).flatMap(({ id }) => {
    const option = own(p.commercialOptions, id);
    const days = daysForTier(p, id);
    const lines = Object.fromEntries(days.flatMap((day, dayIndex) => day.services.flatMap((service) => {
      const line = commercialLineFor(p, id, service, dayIndex);
      return line ? [[service.id, line]] : [];
    })));
    if (!option && !Object.keys(lines).length) return [];
    let presentation = option?.presentation;
    if (presentation) {
      const review = presentation;
      const signatures = Object.fromEntries(days.flatMap((day, dayIndex) => day.services.flatMap((service) => {
        const signature = own(review.signatures, service.id);
        return signature === sellingSignature(p, service, dayIndex) ? [[service.id, signature]] : [];
      })));
      if (Object.keys(signatures).length !== Object.keys(review.signatures).length) presentation = {
        ...review, signatures, charges: Object.fromEntries(Object.entries(review.charges).filter(([serviceId]) => Object.hasOwn(signatures, serviceId))),
      };
    }
    if (option && Object.keys(lines).length === Object.keys(option.lines).length && presentation === option.presentation
      && Object.entries(lines).every(([serviceId, line]) => line === own(option.lines, serviceId))) return [[id, option]];
    changed = true;
    return [[id, { ...option, lines, ...(presentation && { presentation }) }]];
  }));
  return changed || Object.keys(options).length !== Object.keys(p.commercialOptions).length ? { ...p, commercialOptions: options } : p;
}

export interface CommercialRateCandidate {
  quote: CommercialRateQuote | null;
  reason: string | null;
}

const noCard = "No applicable rate card available.";
const serviceCardKind = { Stay: "stay", Transfer: "transport", Experience: "activity", Visa: "visa" } as const;

function mealCode(value?: string): MealPlanCode | undefined {
  const meal = normalize(value);
  if (/\b(epai|ep|ro)\b|room only/.test(meal)) return "EPAI";
  if (/\b(mapai|map|hb)\b|breakfast and dinner|breakfast one meal|half board/.test(meal)) return "MAPAI";
  if (/^(apai|ap|fb|ai)$|all meals|full board|all inclusive/.test(meal)) return "APAI";
  if (/\b(cpai|cp|bb)\b|^(with )?breakfast( included)?$/.test(meal)) return "CPAI";
}

export function describeStayMealPlan(value?: string) {
  const code = mealCode(value);
  const label = code ? mealPlanNames[code].replace(/ \([^)]*\)$/, "") : value?.trim();
  const supplierCode = code ? `${code.slice(0, -2)} / ${code}` : undefined;
  return label ? { label, roomOnly: code === "EPAI", supplierCode } : undefined;
}

/** A chosen room type and meal plan may narrow the eligible cards; never price another room or board silently. */
function stayOptions(
  p: OperationalProposal,
  service: Service,
  card: Extract<RateCard, { kind: "stay" }>,
  previous?: ProposalOptions,
): ProposalOptions | undefined {
  const saved = previous?.kind === "stay" ? previous : undefined;
  const facts = p.operations?.facts[service.id];
  const room = service.customerStay?.roomType || facts?.roomType;
  const meal = service.customerStay?.mealPlan || facts?.mealPlan;
  const roomTypes = card.pricing.roomTypes;
  const mealPlans = card.pricing.mealPlans;
  const typed = roomTypes.find(({ name, id }) => id === room || normalize(name) === normalize(room));
  const savedType = roomTypes.find(({ id }) => id === saved?.roomTypeId);
  const savedMeal = mealPlans.find(({ id }) => id === saved?.mealPlanId);
  const prepared = mealPlans.find(({ name, id }) => id === meal || normalize(name) === normalize(meal)
    || (!!mealCode(meal) && (mealCode(name) ?? mealCode(id)) === mealCode(meal)));
  if ((room && !typed && !saved?.roomTypesById && !saved?.roomPlan)
    || (meal && !prepared)) return undefined;
  const roomPlan = saved?.roomPlan?.map((entry) => {
    const named = entry.roomTypeName?.trim();
    const selected = named
      ? roomTypes.find(({ name, id }) => id === named || normalize(name) === normalize(named))
      : roomTypes.find(({ id }) => id === entry.roomTypeId);
    return { ...entry, roomTypeId: selected?.id };
  });
  if (roomPlan?.some((entry, index) => !entry.roomTypeId &&
    (entry.roomTypeName?.trim() || saved!.roomPlan![index].roomTypeId))) return undefined;
  // Q chooses one meal plan for the hotel. Older stored room allocations can carry their own plan.
  const roomAllocations = isVariantQ() && prepared && saved?.roomAllocations
    ? saved.roomAllocations.map((allocation) => ({ ...allocation, mealPlanId: prepared.id }))
    : undefined;
  return { ...saved, kind: "stay", roomTypeId: typed?.id ?? savedType?.id, mealPlanId: prepared?.id ?? savedMeal?.id,
    ...(roomAllocations && { roomAllocations }),
    ...(roomPlan && { roomPlan }) };
}

function supplyCardIds(p: OperationalProposal, service: Service, supply: SupplyData, dayIndex: number) {
  const kind = serviceCardKind[service.type as keyof typeof serviceCardKind];
  if (!kind) return [];
  const associated = new Set(applicableV4Cards(p, service, supply, p.operations?.rateQuotes?.[service.id]?.options).map(({ id }) => id));
  const link = p.operations?.rateQuotes?.[service.id]?.cardLinkId;
  const selected = p.l?.selections[service.id]?.cardId;
  const vendorCard = service.vendorId?.startsWith("rate-card:") ? service.vendorId.slice("rate-card:".length) : undefined;
  const hotelKey = p.jHotels?.[service.id]?.hotelKey;
  const namedHotels = kind === "stay" && service.title.trim() ? supply.suppliers.filter((supplier) => supplier.kind === "stay"
    && (hotelKey === `supplier:${supplier.id}` || (normalize(supplier.name) === normalize(service.title)
      && normalize(supplier.city) === normalize(p.days[dayIndex]?.location)))) : [];
  for (const card of supply.rateCards) {
    if (card.kind !== kind || card.draft) continue;
    const namedHotel = namedHotels.some(({ id }) => id === card.supplierId);
    if (namedHotels.length && !namedHotel) {
      associated.delete(card.id);
      continue;
    }
    if (card.id === vendorCard || card.id === selected || card.id === link
      || namedHotel) associated.add(card.id);
  }
  return supply.rateCards.filter((card) => associated.has(card.id) && !card.draft)
    .sort((a, b) => Number(b.id === link || b.id === selected) - Number(a.id === link || a.id === selected)
      || b.validFrom.localeCompare(a.validFrom) || a.id.localeCompare(b.id));
}

function supplyCandidate(
  p: OperationalProposal, service: Service, dayIndex: number, signature: string, supply: SupplyData,
): CommercialRateCandidate {
  const previous = p.operations?.rateQuotes?.[service.id];
  let reason: string | null = null;
  for (const card of supplyCardIds(p, service, supply, dayIndex)) {
    let options = card.kind === "stay" ? stayOptions(p, service, card, previous?.options) : previous?.options;
    if (card.kind === "stay" && !options) {
      reason ??= "The card does not cover the selected room type or meal plan.";
      continue;
    }
    const vehicleType = service.vehicle?.type;
    if (card.kind === "transport" && vehicleType) {
      const type = normalize(vehicleType);
      const vehicle = card.pricing.vehicles.find(({ id, name, model }) => [id, name, model].some((value) => normalize(value) === type));
      if (!vehicle) {
        reason ??= "The card does not cover the selected vehicle.";
        continue;
      }
      options = { ...(options?.kind === "transport" ? options : undefined), kind: "transport", vehicleId: vehicle.id };
    }
    const selected: V4RateQuote = { cardLinkId: card.id, mode: "card", options };
    const rate = resolveV4Rate(p, service, supply, selected, { refresh: true });
    const pin = rate?.pin;
    if (!rate || !pin || rate.blocker || pin.result.status !== "priced" || pin.result.total === null) {
      reason ??= (rate && v4RateBlockers(rate)[0]) ?? noCard;
      continue;
    }
    const supplier = supply.vendors.find(({ id }) => id === card.vendorId)?.name || service.vendorName
      || supply.suppliers.find(({ id }) => id === card.supplierId)?.name || service.title;
    return { reason: null, quote: {
      supplier, amount: pin.result.total, currency: pin.result.currency, cardId: pin.cardId, cardName: pin.cardLabel,
      revision: pin.revision, signature, request: pin.request, result: pin.result,
      lines: pin.result.lines.map(({ label, season, date, amount }) => ({ label, season, date, amount })),
    } };
  }
  return { quote: null, reason };
}

function hotelCandidate(
  p: OperationalProposal, service: Service, dayIndex: number, signature: string,
): CommercialRateCandidate {
  if (service.type !== "Stay") return { quote: null, reason: null };
  const hotelKey = p.jHotels?.[service.id]?.hotelKey;
  const day = p.days[dayIndex];
  const card = gCards().find(({ id, hotel }) => hotelKey === `card:${id}`
    || (normalize(hotel.name) === normalize(service.title) && normalize(hotel.city) === normalize(day.location)));
  if (!card || !service.customerStay) return { quote: null, reason: null };
  const allocation = p.operations?.rateQuotes?.[service.id]?.options;
  if (allocation?.kind === "stay" && (allocation.roomPlan || allocation.roomIds))
    return { quote: null, reason: "This card cannot price the selected room allocation." };
  const meal = mealCode(service.customerStay.mealPlan);
  const room = card.roomTypes.find(({ name }) => normalize(name) === normalize(service.customerStay!.roomType));
  const previous = p.gStays?.[service.id]?.offer;
  const previousRooms = previous?.hotel.cardId !== card.id ? [] : previous.roomAssignments.flatMap((assignment) =>
    assignment.resolution ? [assignment.resolution] : []);
  const chosenRoom = room?.id || (previousRooms[0]?.roomTypeName === service.customerStay.roomType
    && previousRooms.every(({ roomTypeId }) => roomTypeId === previousRooms[0].roomTypeId) ? previousRooms[0].roomTypeId : undefined);
  if (!meal || (!chosenRoom && service.customerStay.roomType) || !card.mealPlans.includes(meal))
    return { quote: null, reason: "The card does not cover the selected room type or meal plan." };
  const date = addDays(p.start, dayIndex);
  const nights = daysBetween(service.customerStay.checkIn, service.customerStay.checkOut);
  if (!isCivilDate(date) || !Number.isInteger(nights) || nights < 1 || dayIndex + nights >= p.days.length
    || date < card.validity.from || addDays(date, nights - 1) > card.validity.to)
    return { quote: null, reason: "The card does not cover every stay night." };
  const draft = roomsDraft(p, { hotel: cardHotel(card), dayId: day.id, nights, mealPlan: meal });
  const selection = p.l?.selections[service.id];
  const rooms = draft.rooms.map((room) => {
    const saved = p.l?.rooms.find(({ id }) => id === room.id);
    return { ...room, occupants: room.occupants.map((occupant) => {
      if (occupant.category !== "child" || !occupant.travellerId) return occupant;
      const child = occupant.travellerId;
      const explicit = selection?.childBeds?.[child] ?? saved?.childBeds[child];
      const bed = explicit === "With bed" ? "extra-bed" : explicit === "Without bed" ? "cnb" : saved?.beds?.[child];
      return bed ? { ...occupant, bed } : occupant;
    }) };
  });
  const choice = chosenRoom ? Object.fromEntries(rooms.map(({ id }) => [id, chosenRoom])) : {};
  const offer = resolveOffer(toStayRequirement(p, { ...draft, rooms }), card, choice);
  if (offer.match !== "full" || offer.totalIsEstimate || offer.total === undefined
    || (chosenRoom && offer.roomAssignments.some(({ resolution }) => resolution?.roomTypeId !== chosenRoom)))
    return { quote: null, reason: offer.blockers[0] || offer.needsConfirmation[0] || "The hotel must confirm the selected stay." };
  return { reason: null, quote: {
    supplier: card.vendor.name, cardId: card.id, cardName: card.source.title || card.hotel.name,
    revision: card.revision, amount: offer.total, currency: offer.currency, signature, hotelOffer: offer,
    lines: offer.roomAssignments.flatMap(({ resolution }) => resolution?.lines.map(({ label, seasonName, night, amount }) => ({
      label, season: seasonName, date: night, amount,
    })) ?? []),
  } };
}

export function commercialRateCandidate(p: OperationalProposal, serviceId: string, supply = v4SupplyFor(p)): CommercialRateCandidate {
  const placed = placeOf(p, serviceId);
  if (!placed) return { quote: null, reason: noCard };
  const { service, dayIndex } = placed;
  if (service.type === "Transfer" && service.vehicle?.fleet?.length)
    return { quote: null, reason: "Enter the all-in supplier cost for the selected vehicles." };
  const signature = serviceSignature(p, service, dayIndex);
  const resolved = supply ? supplyCandidate(p, service, dayIndex, signature, supply) : undefined;
  if (resolved?.quote) return resolved;
  const hotel = hotelCandidate(p, service, dayIndex, signature);
  if (hotel.quote) return hotel;
  const reason = resolved?.reason || hotel.reason;
  return { quote: null, reason: reason && reason !== noCard ? `${noCard} ${reason}` : noCard };
}
