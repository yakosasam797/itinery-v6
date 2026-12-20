import { splitAmount, sum, type BreakdownTraveller, type PriceBreakdown } from "../customer/price-breakdown";
import type { OperationalProposal } from "../l-types";
import { familyIdOf } from "../v4b/families-model";
import { daysForTier, tiersOf } from "../v4b/tiers-model";
import { roomsAtStay } from "../v4e/rooms-model";
import { travellerLabels } from "../v4e/traveller-labels";
import { commercialSellingSignature, commercialSummary } from "../v4o/commercial";
import { stayRoomLabels } from "../v4r/rooming";
import { isVariantR } from "../variant";

export interface SellingCharge {
  label: string;
  amount: number;
  /** Omit to share the charge across the eligible travellers for the service. */
  travellerIds?: string[];
}

export interface DetailedSellingDraft {
  mode: "package" | "detailed";
  charges: Record<string, SellingCharge[]>;
}

export interface StoredDetailedSelling extends DetailedSellingDraft {
  signatures: Record<string, string>;
}

const own = <T>(record: Record<string, T> | undefined, id: string) =>
  record && Object.hasOwn(record, id) ? record[id] : undefined;
const money = (amount: number) => Number.isSafeInteger(amount) && amount >= 0;

export function detailedSelling(p: OperationalProposal, optionId: string): DetailedSellingDraft {
  const stored = own(p.commercialOptions, optionId)?.presentation;
  if (!stored) return { mode: "package", charges: {} };
  const current = new Set(daysForTier(p, optionId).flatMap(({ services }) => services.map(({ id }) => id)));
  const charges = Object.fromEntries(Object.entries(stored.charges).filter(([id]) =>
    current.has(id) && own(stored.signatures, id) === commercialSellingSignature(p, id)));
  return { mode: stored.mode, charges };
}

function sellingPeople(p: OperationalProposal): BreakdownTraveller[] {
  if (!p.l?.travellers.length) return Array.from({ length: p.travelers }, (_, index) => {
    const kind = index >= p.travelers - (p.infants ?? 0) ? "infant"
      : index >= p.travelers - (p.infants ?? 0) - (p.children ?? 0) ? "child" : "adult";
    return { id: `traveller-${index}`, name: `Traveller ${index + 1}`, kind };
  });
  const labels = travellerLabels(p.l.travellers, (person) => familyIdOf(p, person));
  return p.l.travellers.map((person) => ({
    id: person.id, name: person.name.trim() || labels.get(person.id) || person.category,
    kind: person.category === "Adult" ? "adult" : person.category === "Child" ? "child" : "infant",
    age: person.category === "Adult" ? undefined : person.age,
  }));
}

export function detailedSellingContext(p: OperationalProposal, optionId: string, draft = detailedSelling(p, optionId)) {
  const summary = commercialSummary(p, optionId);
  const travellers = sellingPeople(p);
  const r = isVariantR();
  const services = summary.services.map(({ service, supplierCost }) => {
    const { id, title, type, optional } = service;
    const options = p.operations?.rateQuotes?.[id]?.options;
    const selected = (options?.kind === "activity" ? options.participantIds : undefined) ?? p.l?.selections[id]?.participantIds;
    const assignedRooms = type === "Stay" ? roomsAtStay(p, service) : [];
    const declaredLabels = r ? stayRoomLabels(p, assignedRooms) : undefined;
    const rooms = assignedRooms.flatMap((room) => {
      const people = room.travellerIds.filter((person) => !selected?.length || selected.includes(person));
      return people.length ? [{ label: [declaredLabels?.get(room.id) ?? room.label, room.roomType].filter(Boolean).join(" · "), travellerIds: people }] : [];
    });
    const roomGuests = rooms.flatMap(({ travellerIds }) => travellerIds);
    const scope = roomGuests.length ? roomGuests : selected;
    const eligible = travellers.filter(({ id: person }) => !scope?.length || scope.includes(person));
    const paidByDefault = type === "Flight" || type === "Visa" ? eligible : eligible.filter(({ kind }) => kind !== "infant");
    return { id, title, optional: Boolean(optional), rooms, type, supplierCost,
      eligibleTravellerIds: eligible.map(({ id }) => id),
      defaultTravellerIds: (paidByDefault.length ? paidByDefault : eligible).map(({ id }) => id) };
  });
  const required = services.filter(({ optional }) => !optional);
  const allocated = sum(required.flatMap(({ id }) => (own(draft.charges, id) ?? []).map(({ amount }) => amount)));
  const target = summary.preTaxTotal;
  const issues: string[] = [];
  if (draft.mode === "detailed") {
    if (target === null) issues.push("Set the option’s package price before sharing the detailed breakdown.");
    const missing = required.filter(({ id }) => !own(draft.charges, id)?.length);
    if (missing.length) issues.push(`Add a customer selling amount for ${missing.length} included ${missing.length === 1 ? "service" : "services"}.`);
    if (target !== null && allocated !== target) issues.push("Match the included selling amounts to the package subtotal before customer tax.");
  }
  return { services, travellers, target, allocated, issues };
}

export function setDetailedSelling(p: OperationalProposal, optionId: string, draft: DetailedSellingDraft): Partial<OperationalProposal> {
  if (!tiersOf(p).some(({ id }) => id === optionId)) throw new Error("Choose a proposal option.");
  if (draft.mode !== "package" && draft.mode !== "detailed") throw new Error("Choose how to show the customer price.");
  const { services } = detailedSellingContext(p, optionId, draft);
  const byId = new Map(services.map((service) => [service.id, service]));
  const entries = Object.entries(draft.charges).filter(([, charges]) => charges.length);
  const charges = Object.fromEntries(entries.map(([id, rows]) => {
    const service = byId.get(id);
    if (!service) throw new Error("A service in the breakdown changed. Review it before saving.");
    if (rows.length > 100 || !money(sum(rows.map(({ amount }) => amount)))) throw new Error("Enter a valid whole-rupee total.");
    return [id, rows.map(({ label: text, amount, travellerIds }) => {
      const label = text.trim();
      if (!label || label.length > 120 || !money(amount)) throw new Error("Enter a customer charge label and a whole-rupee amount of zero or more.");
      if (travellerIds && (new Set(travellerIds).size !== travellerIds.length ||
        travellerIds.some((person) => !service.eligibleTravellerIds.includes(person))))
        throw new Error(`Choose eligible travellers for ${service.title}.`);
      const people = travellerIds?.length ? travellerIds : service.defaultTravellerIds;
      if (amount > 0 && !people.length) throw new Error(`Assign the selling amount for ${service.title} to a traveller.`);
      return { label, amount, ...(travellerIds?.length && { travellerIds: [...travellerIds] }) };
    })];
  }));
  const presentation = { mode: draft.mode, charges,
    signatures: Object.fromEntries(entries.map(([id]) => [id, commercialSellingSignature(p, id)!])) };
  const option = own(p.commercialOptions, optionId);
  return { commercialOptions: { ...p.commercialOptions, [optionId]: { lines: {}, ...option, presentation } } };
}

/** Project reviewed charges or a private package allocation into the existing customer allocator. */
export function customerSellingRows(p: OperationalProposal, optionId: string, people: BreakdownTraveller[], safe: (value: string) => string,
  allocatePackage = false,
) {
  const draft = detailedSelling(p, optionId);
  const context = detailedSellingContext(p, optionId, draft);
  const publicPeople = new Map(people.map((person) => [person.id, person]));
  const packageTotals = new Map<string, number>();
  if (allocatePackage && draft.mode === "package" && context.target !== null) {
    const included = context.services.filter(({ optional }) => !optional);
    const costs = included.map(({ supplierCost }) => supplierCost ?? 0);
    const totals = splitAmount(context.target, costs.some(Boolean) ? costs : included.map(() => 1));
    if (totals) included.forEach(({ id }, index) => packageTotals.set(id, totals[index]));
  }
  return {
    ...context,
    mode: draft.mode,
    services: context.services.map((service) => {
      const packageTotal = packageTotals.get(service.id);
      if (packageTotal !== undefined) {
        // The package amount follows the itinerary's rooms and service participation.
        // These internal weights are discarded before the family package shares are published.
        const guests = new Set(service.defaultTravellerIds);
        const allocation = service.rooms.length ? service.rooms.map(({ travellerIds }) => {
          const eligible = travellerIds.filter((id) => guests.has(id));
          return eligible.length ? eligible : travellerIds;
        }) : [service.defaultTravellerIds.length ? service.defaultTravellerIds : people.map(({ id }) => id)];
        const rows = allocation.map((travellerIds) => ({
          text: "", value: packageTotal / allocation.length, travellerIds,
        }));
        return { ...service, rows, total: packageTotal, prices: null };
      }
      const rows = (own(draft.charges, service.id) ?? []).map(({ label, amount, travellerIds }) => ({
        text: safe(label) || "Included service",
        value: amount,
        travellerIds: travellerIds?.length ? travellerIds : service.defaultTravellerIds,
      }));
      const prices = new Map<string, number>();
      if (service.optional) for (const row of rows) {
        const shares = splitAmount(row.value, row.travellerIds.map(() => 1));
        row.travellerIds.forEach((id, index) => prices.set(id, (prices.get(id) ?? 0) + (shares?.[index] ?? 0)));
      }
      const amountSet = new Set(prices.values());
      const named: NonNullable<PriceBreakdown["optional"][number]["prices"]> = prices.size && amountSet.size === 1
        ? [{ who: prices.size > 1 ? "per person" : `for ${publicPeople.get(prices.keys().next().value!)?.name ?? "one traveller"}`, amount: amountSet.values().next().value! }]
        : [...prices].map(([id, amount]) => ({ who: `for ${publicPeople.get(id)?.name ?? "one traveller"}`, amount }));
      return { ...service, rows, total: sum(rows.map(({ value }) => value)), prices: named.length ? named : null };
    }),
  };
}
