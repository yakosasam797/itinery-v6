import {
  quoteService,
  requestFromProposal,
  type ProposalOptions,
  type QuoteRequest,
  type QuoteResult,
  type RateCard,
  type SupplyData,
  type SupplyKind,
} from "../supply";
import { addDays, isCivilDate } from "../supply/dates";
import { cardName } from "../vendors/model";
import { priceFixTarget } from "../vendors/price-fix";
import { dateLabel } from "./direction-model";
import type { OperationalProposal } from "./l-types";
import type { Service } from "./model";
import { isVariantB, round4Version } from "./variant";
import { familyIdOf } from "./v4b/families-model";
import { servicesForTier } from "./v4b/tiers-model";

interface RatePin {
  cardId: string;
  revision: number;
  cardLabel: string;
  request: QuoteRequest;
  result: QuoteResult;
  pricedAt: string;
  inputs: string;
  roomType?: string;
  mealPlan?: string;
}

export interface V4RateQuote {
  cardLinkId?: string;
  options?: ProposalOptions;
  mode?: "card" | "manual";
  pin?: RatePin;
  blocker?: string;
}

// The older studios share storage. Only the V4 view activates this projection.
const v4 = Symbol.for("paryatech.proposal.v4-rate-pricing");
type RateProposal = OperationalProposal & { [v4]?: SupplyData };

export function v4SupplyFor(p: RateProposal): SupplyData | undefined {
  return p[v4];
}

export function activateV4Rates(
  p: OperationalProposal,
  supply: SupplyData,
): OperationalProposal {
  return { ...p, [v4]: supply } as RateProposal;
}

export function v4RateFor(
  p: RateProposal,
  service: Service,
): V4RateQuote | undefined {
  return p[v4] ? p.operations?.rateQuotes?.[service.id] : undefined;
}

export function v4RatesActive(p: RateProposal): boolean {
  return !!p[v4];
}

export function v4PinnedCard(p: RateProposal, service: Service): RateCard | undefined {
  const pin = v4RateFor(p, service)?.pin;
  const card = pin && p[v4]?.rateCards.find(({ id }) => id === pin.cardId);
  return card ? revisionOf(card, pin.revision) : undefined;
}

export function v4VendorNames(p: RateProposal): string[] {
  return p[v4]?.vendors.map(({ name }) => name) ?? [];
}

export function v4RateCardUpdated(p: RateProposal, rate: V4RateQuote): boolean {
  const pin = rate.pin;
  return (
    rate.mode !== "manual" &&
    !!pin &&
    !!p[v4]?.rateCards.some(
      (card) => card.id === pin.cardId && card.revision > pin.revision,
    )
  );
}

export function cardLabel(card: RateCard): string {
  return cardName(card);
}

export function rateCardTestHref(
  p: OperationalProposal,
  service: Service,
  cardId: string,
  section = "Itinerary",
): string {
  const params = new URLSearchParams({
    version: round4Version(),
    module: "vendors",
    vendorView: "rate-card",
    id: cardId,
    tab: "test",
    from: "proposal",
    proposal: p.id,
    section,
    service: service.id,
  });
  return `?${params}`;
}

const testDraftKey = "parya.v4.test-price-draft";

export function rememberTestDraft(href: string, pin: RatePin) {
  try {
    const params = new URLSearchParams(href);
    sessionStorage.setItem(testDraftKey, JSON.stringify({
      scope: testDraftScope(params), revision: pin.revision, request: pin.request,
    }));
  } catch {
    // The saved proposal remains a usable prefill when browser storage is unavailable.
  }
}

const testDraftScope = (params: URLSearchParams) =>
  ["proposal", "service", "id", "testDraft"].map((key) => params.get(key)).join("/");

export function testDraftFor(url = new URL(location.href)): { revision: number; request: QuoteRequest } | undefined {
  if (!url.searchParams.has("testDraft")) return undefined;
  try {
    const draft = JSON.parse(sessionStorage.getItem(testDraftKey) ?? "null");
    if (draft?.scope === testDraftScope(url.searchParams) && draft.request) return draft;
  } catch {
    return undefined;
  }
}

export function rateCardFixHref(
  p: OperationalProposal, service: Service, rate: V4RateQuote, reason: string, section?: string,
): string | undefined {
  const pin = rate.pin;
  const card = (p as RateProposal)[v4]?.rateCards.find(({ id }) => id === pin?.cardId);
  if (!card || !pin || !pin.result.blockers.includes(reason)) return undefined;
  const target = priceFixTarget(reason, card, pin.request, pin.result);
  const params = new URLSearchParams(rateCardTestHref(p, service, card.id, section).slice(1));
  params.set("tab", target.tab);
  if (target.edit) params.set("editing", "1");
  if (target.focus) params.set("focus", target.focus);
  return "?" + params;
}

export function v4RateIssue(p: OperationalProposal, service: Service, section?: string) {
  const rate = v4RateFor(p, service);
  const reason = rate && rate.mode !== "manual" ? v4RateBlockers(rate)[0] : undefined;
  const href = rate && reason ? rateCardFixHref(p, service, rate, reason, section) : undefined;
  const card = (p as RateProposal)[v4]?.rateCards.find(({ id }) => id === rate?.pin?.cardId);
  const missingGuest = reason?.match(/Missing or invalid price for .+ · (adult|child|infant)\.$/)?.[1];
  const label = missingGuest && card ? `Add the ${missingGuest} price on ${cardName(card)}` : reason;
  return { href, label: label ?? "Enter a manual quote", action: missingGuest ? `Add ${missingGuest} price` : href ? "Fix rate" : "Edit costing" };
}

export function proposalTestRequest(p: OperationalProposal, serviceId: string, card: RateCard) {
  const service = p.days.flatMap(({ services }) => services).find(({ id }) => id === serviceId);
  if (!service || family(service) !== card.kind) return undefined;
  const rate = p.operations?.rateQuotes?.[serviceId];
  if (rate?.pin?.cardId === card.id) return rate.pin.request;
  return travelRequest(p, service, card, rate?.options);
}

function inventorySupplierIds(
  service: Service,
  supply: SupplyData,
): Set<string> {
  const kind = family(service);
  return new Set(
    supply.suppliers
      .filter(
        (supplier) =>
          supplier.kind === kind &&
          !!service.inventoryItemId &&
          (supplier.inventoryItemIds.includes(service.inventoryItemId) ||
            service.inventoryItemId === crmOfferingId(supplier.id, service.vendorId)),
      )
      .map(({ id }) => id),
  );
}

function crmOfferingId(supplierId: string, vendorId?: string) {
  return `crm:${supplierId}:${vendorId ?? ""}`;
}

export function supplySupplierFor(
  service: Service,
  supply: SupplyData,
  supplierId?: string,
) {
  const ids = supplierId ? new Set([supplierId]) : inventorySupplierIds(service, supply);
  return supply.suppliers.find(({ id }) => ids.has(id));
}

function vendorMatches(service: Service, card: RateCard, supply: SupplyData) {
  const vendorBound = service.inventoryItemId?.startsWith("crm:") ||
    supply.vendors.some(({ id }) => id === service.vendorId);
  return !vendorBound || service.vendorId === card.vendorId;
}

export function applicableV4Cards(
  p: OperationalProposal,
  service: Service,
  supply: SupplyData,
  options?: ProposalOptions,
): RateCard[] {
  const suppliers = inventorySupplierIds(service, supply);
  const date = pricingDate(p, service, options);
  return supply.rateCards.filter(
    (card) =>
      card.kind === family(service) &&
      suppliers.has(card.supplierId) &&
      vendorMatches(service, card, supply) &&
      !card.draft &&
      covers(card, date),
  );
}

export function supplyOfferings(supply: SupplyData): Service[] {
  const types = {
    stay: "Stay",
    transport: "Transfer",
    activity: "Experience",
    visa: "Visa",
  };
  return supply.suppliers.flatMap((supplier) => {
    const vendorIds = new Set(
      supply.rateCards.filter((card) => card.supplierId === supplier.id && !card.draft).map((card) => card.vendorId),
    );
    return [...vendorIds].flatMap((vendorId) => {
      const vendor = supply.vendors.find(({ id }) => id === vendorId);
      if (!vendor) return [];
      const key = crmOfferingId(supplier.id, vendorId);
      const ids = supplier.inventoryItemIds.length ? supplier.inventoryItemIds : [key];
      return ids.map((id): Service => ({
        id: id === key ? key : key + ":" + id,
        inventoryItemId: id,
        vendorId,
        vendorName: vendor.name,
        type: types[supplier.kind],
        title: supplier.name,
        description: supplier.description,
        time: supplier.kind === "stay" ? "14:00" : "09:00",
        price: 0,
        cost: 0,
        image: "",
        layout: "text",
        internalNote: "",
        optional: false,
      }));
    });
  });
}

function family(service: Service): SupplyKind | undefined {
  switch (service.type) {
    case "Stay":
      return "stay";
    case "Transfer":
      return "transport";
    case "Experience":
      return "activity";
    case "Visa":
      return "visa";
  }
}

function hasManualPrice(p: OperationalProposal, service: Service): boolean {
  const manual = p.l?.selections[service.id]?.manual;
  return (
    !!manual &&
    (manual.confirmed ||
      !!manual.reference.trim() ||
      manual.supplierNet != null ||
      manual.selling != null)
  );
}

export function revisionOf(
  card: RateCard,
  revision: number,
): RateCard | undefined {
  if (card.revision === revision) return card;
  const snapshot = card.history[revision]?.previousSnapshot;
  return snapshot
    ? { ...snapshot, revision, history: card.history.slice(0, revision) }
    : undefined;
}

function covers(card: RateCard, date: string): boolean {
  return isCivilDate(date) && card.validFrom <= date && date <= card.validTo;
}

function serviceDate(p: OperationalProposal, service: Service): string {
  const day = p.days.findIndex((row) =>
    row.services.some(({ id }) => id === service.id),
  );
  return day < 0 ? "" : addDays(p.start, day);
}

function pricingDate(p: OperationalProposal, service: Service, options?: ProposalOptions) {
  return options?.kind === "visa" && options.applicationDate
    ? options.applicationDate : serviceDate(p, service);
}

function proposalWithPeople(p: OperationalProposal, ids: readonly string[]): OperationalProposal {
  if (!p.l) return p;
  const travellers = p.l.travellers.filter(({ id }) => ids.includes(id));
  return {
    ...p,
    l: { ...p.l, travellers },
    travelers: travellers.length,
    children: travellers.filter(({ category }) => category === "Child").length,
    infants: travellers.filter(({ category }) => category === "Infant").length,
  };
}

function travelRequest(
  p: OperationalProposal,
  service: Service,
  card: RateCard,
  options?: ProposalOptions,
): QuoteRequest {
  const variantB = isVariantB() || !!p.tiers?.length || !!p.l?.families?.length;
  const participantIds = p.l?.selections[service.id]?.participantIds;
  if (card.kind === "activity" && p.l?.travellers.length) {
    const active = p.l.travellers.map(({ id }) => id);
    const selected = options?.kind === "activity" ? options : undefined;
    const requested = selected?.participantIds ?? (variantB ? participantIds : undefined);
    return requestFromProposal(p, service, card, {
      ...selected,
      participantIds: variantB
        ? requested?.length ? requested : active
        : requested?.filter((id) => active.includes(id)) ?? active,
    });
  }
  const subset = variantB && participantIds?.length ? proposalWithPeople(p, participantIds) : p;
  const participantBlocker = subset !== p && subset.travelers !== participantIds!.length
    ? ["Select valid participants from the proposal."] : [];
  if (card.kind === "transport") {
    const selected = options?.kind === "transport" ? options : undefined;
    const { pricing } = card;
    const request = requestFromProposal(subset, service, card, {
      ...selected,
      routeId:
        selected?.routeId ??
        (pricing.method === "fixed-transfer"
          ? pricing.routes.find(({ id }) => id === service.inventoryItemId)?.id
          : undefined),
      packageId:
        selected?.packageId ??
        (pricing.method === "local-package"
          ? (
              pricing.packages.find(
                ({ id }) => id === service.inventoryItemId,
              ) ?? pricing.packages[0]
            )?.id
          : undefined),
    });
    return participantBlocker.length
      ? { ...request, inputBlockers: [...(request.inputBlockers ?? []), ...participantBlocker] } : request;
  }
  const stay = options?.kind === "stay" ? options : undefined;
  // V4 · E: a stay with its own room plan prices exactly the rooms in that plan.
  if (card.kind === "stay" && stay?.roomPlan) return stayFitsItinerary(p, service, requestFromProposal(p, service, card, stay));
  const rooms = p.l?.rooms ?? [];
  const roomFamilies = new Set(rooms.map((room) => familyIdOf(p, room)));
  const staying = variantB && card.kind === "stay" && rooms.length && p.l?.travellers.some((person) => !roomFamilies.has(familyIdOf(p, person)))
    ? proposalWithPeople(p, p.l.travellers.filter((person) => roomFamilies.has(familyIdOf(p, person))).map(({ id }) => id))
    : p;
  const request = requestFromProposal(
    card.kind === "visa" ? subset : staying,
    service,
    card,
    staying !== p ? { ...stay, kind: "stay", roomIds: stay?.roomIds ?? rooms.map(({ id }) => id) }
      : options?.kind === card.kind ? options : undefined,
  );
  if (request.kind === "visa" && participantBlocker.length) {
    return { ...request, inputBlockers: [...(request.inputBlockers ?? []), ...participantBlocker] };
  }
  return stayFitsItinerary(p, service, request);
}

function stayFitsItinerary(p: OperationalProposal, service: Service, request: QuoteRequest): QuoteRequest {
  const remaining =
    p.days.length -
    1 -
    p.days.findIndex((day) =>
      day.services.some((line) => line.id === service.id),
    );
  if (request.kind === "stay" && request.nights > remaining) {
    return {
      ...request,
      inputBlockers: [
        ...(request.inputBlockers ?? []),
        "Stay checkout must fit within the itinerary.",
      ],
    };
  }
  return request;
}

function pinRate(
  p: OperationalProposal,
  service: Service,
  card: RateCard,
  rate: V4RateQuote,
  now: string,
): RatePin {
  let request = travelRequest(p, service, card, rate.options);
  const inputs = JSON.stringify({ request, options: rate.options });
  if (
    rate.pin?.cardId === card.id &&
    rate.pin.revision === card.revision &&
    rate.pin.inputs === inputs
  )
    return rate.pin;

  let result = quoteService(card, request);
  if (request.kind === "stay" && card.kind === "stay") {
    const options = rate.options?.kind === "stay" ? rate.options : undefined;
    const { roomTypes, mealPlans } = card.pricing;
    const stay = request;
    const candidates = (
      options?.roomTypeId ? [options.roomTypeId] : roomTypes.map(({ id }) => id)
    ).flatMap((roomTypeId) =>
      (options?.mealPlanId
        ? [options.mealPlanId]
        : mealPlans.map(({ id }) => id)
      ).map((mealPlanId) => ({ ...stay, roomTypeId, mealPlanId })),
    );
    for (const candidate of candidates) {
      const quoted = quoteService(card, candidate);
      if (
        (quoted.status === "priced" &&
          (result.status !== "priced" || quoted.total! < result.total!)) ||
        (result.status !== "priced" && result.roomingIssues?.length && !quoted.roomingIssues?.length)
      ) {
        request = candidate;
        result = quoted;
      }
    }
  }

  return {
    cardId: card.id,
    revision: card.revision,
    cardLabel: cardName(card, (p as RateProposal)[v4]?.suppliers.find(({ id }) => id === card.supplierId)),
    request,
    result,
    pricedAt: now,
    inputs,
    ...(card.kind === "stay" && request.kind === "stay"
      ? {
          // V4 · E: a stay's rooms can be different room types ("Standard + Deluxe").
          roomType: request.roomPlan
            ? [...new Set((request.roomAllocations ?? []).map((room) => card.pricing.roomTypes.find(
                ({ id }) => id === (room.roomTypeId ?? request.roomTypeId))?.name).filter(Boolean))].join(" + ") || undefined
            : card.pricing.roomTypes.find(
            ({ id }) => id === request.roomTypeId,
          )?.name,
          mealPlan: card.pricing.mealPlans.find(
            ({ id }) => id === request.mealPlanId,
          )?.name,
        }
      : {}),
  };
}

export function resolveV4Rate(
  p: OperationalProposal,
  service: Service,
  supply: SupplyData,
  previous: V4RateQuote = {},
  { refresh = false, now = new Date().toISOString() } = {},
): V4RateQuote | undefined {
  const kind = family(service);
  if (!kind) return undefined;
  if (!previous.cardLinkId && !previous.pin) {
    const ids = [
      p.operations?.costings?.[service.id]?.cardId,
      p.l?.selections[service.id]?.cardId,
      service.vendorId?.startsWith("rate-card:")
        ? service.vendorId.slice("rate-card:".length)
        : undefined,
    ];
    const explicit = supply.rateCards.find(
      (card) => card.kind === kind && ids.includes(card.id),
    );
    if (explicit) previous = { ...previous, cardLinkId: explicit.id };
  }
  const pinId = previous.pin?.cardId;
  const suppliers = inventorySupplierIds(service, supply);
  // A prior automatic pin is a known source even if an inventory association is later removed.
  const cards = supply.rateCards.filter(
    (card) =>
      card.kind === kind &&
      !card.draft &&
      vendorMatches(service, card, supply) &&
      (previous.cardLinkId
        ? card.id === previous.cardLinkId
        : card.id === pinId || suppliers.has(card.supplierId)),
  );
  if (
    previous.mode === "manual" ||
    (previous.mode !== "card" && hasManualPrice(p, service))
  ) {
    return previous.mode === "manual"
      ? previous
      : { ...previous, mode: "manual" };
  }
  if (!suppliers.size && !previous.cardLinkId && !pinId) return undefined;

  const date = pricingDate(p, service, previous.options);
  const latest = cards.find(({ id }) => id === pinId);
  const pinned =
    latest && previous.pin
      ? revisionOf(latest, previous.pin.revision)
      : undefined;
  const applicable = cards
    .filter((card) => covers(card, date) && (refresh || card.id !== pinId))
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom) || a.id.localeCompare(b.id));
  const preferred = refresh ? latest : pinned;
  const ordered =
    preferred && covers(preferred, date)
      ? [preferred, ...applicable.filter(({ id }) => id !== preferred.id)]
      : applicable;
  // A stay or multi-day hire may start in two cards but finish in only one.
  // Keep the pinned card first when it still covers the whole request.
  const card =
    ordered.find((candidate) => {
      const request = travelRequest(p, service, candidate, previous.options);
      const last =
        request.kind === "stay"
          ? addDays(date, request.nights - 1)
          : request.kind === "transport"
            ? (request.endDate ??
              addDays(date, (request.billableDays ?? 1) - 1))
            : date;
      return last >= date && covers(candidate, last);
    }) ?? ordered[0];

  if (card) {
    // Preserve a curated participant list from an old costing on first use.
    const participants = p.l?.selections[service.id]?.participantIds;
    const travellers = p.l?.travellers ?? [];
    const rate =
      kind === "activity" &&
      !previous.pin &&
      !previous.options &&
      participants &&
      participants.length < travellers.length &&
      participants.every((id) => travellers.some((person) => person.id === id))
        ? {
            ...previous,
            options: {
              kind: "activity" as const,
              participantIds: participants,
            },
          }
        : previous;
    const pin = pinRate(p, service, card, rate, now);
    return rate.pin === pin && !rate.blocker
      ? rate
      : { ...rate, pin, blocker: undefined };
  }

  const blocker = !date
    ? "Add this service to a dated itinerary day."
    : latest && !pinned && !refresh
      ? "The pinned rate card revision is unavailable."
      : latest && covers(latest, date) && !refresh
        ? "Refresh the rate card to price this date."
        : `No rate card covers ${dateLabel(date)}.`;
  return previous.blocker === blocker ? previous : { ...previous, blocker };
}

export function v4RateBlockers(rate: V4RateQuote): readonly string[] {
  if (rate.blocker) return [rate.blocker];
  const result = rate.pin?.result;
  if (!result) return ["Select an applicable rate card."];
  if (result.status === "priced") return [];
  if (result.blockers.length) return result.blockers;
  return [result.status === "on-request" ? "Supplier confirmation is needed for this quote." : "The supplier rate is unavailable."];
}

export function reconcileV4Rates(
  p: OperationalProposal,
  supply: SupplyData,
  now: string,
  tierId?: string,
): OperationalProposal {
  const before = p.operations?.rateQuotes;
  const selected = tierId === undefined ? undefined : new Set(servicesForTier(p, tierId).map(({ id }) => id));
  const entries = p.days.flatMap(({ services }) => services).flatMap((service) => {
    const prior = before?.[service.id];
    const rate = !selected || selected.has(service.id)
      ? resolveV4Rate(p, service, supply, prior, { now }) : prior;
    return rate ? [[service.id, rate] as const] : [];
  });
  if (
    entries.length === Object.keys(before ?? {}).length &&
    entries.every(([id, rate]) => rate === before?.[id])
  )
    return p;
  if (!p.operations) return p;
  return {
    ...p,
    operations: {
      ...p.operations,
      rateQuotes: Object.fromEntries(entries),
      ratesReviewed: false,
    },
  };
}
