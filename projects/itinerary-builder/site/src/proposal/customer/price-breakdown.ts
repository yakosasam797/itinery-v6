import { createFormatters } from "@paryatech/format";
import type { BillingMode, CustomerFamilyView, FamilyPriceDetails, FamilyShare } from "../v4b/contracts";

export const partLabels = {
  stays: "Stays", transfers: "Transfers", activities: "Activities",
  flights: "Flights", visa: "Visa", other: "Other",
} as const;
export type BreakdownPart = keyof typeof partLabels;
export type TravellerKind = "adult" | "child" | "infant";
export type Bed = "extra-bed" | "no-bed" | "existing-bed" | "cot";

export interface BreakdownTraveller {
  id: string;
  name: string;
  kind: TravellerKind;
  age?: number;
  bed?: Bed;
  roomNote?: string;
}
export interface BreakdownShare {
  travellerId: string;
  parts: Partial<Record<BreakdownPart, number>>;
  beforeTax: number;
  tax: number;
  total: number;
}
export interface BreakdownRow {
  text: string;
  each?: string;
  amount: number;
  travellerIds: string[];
}
export interface BreakdownItem {
  serviceId: string;
  part: BreakdownPart;
  title: string;
  when: string;
  detail: string;
  rows: BreakdownRow[];
  total: number;
  sharedEqually?: boolean;
  coveredServiceIds?: string[];
}
export interface BreakdownTax {
  id: "package-gst" | "gst-hotel" | "gst-transport" | "gst-activity" | "gst-service";
  label: string;
  ratePercent: number;
  base: number;
  amount: number;
}
export interface PriceBreakdown extends FamilyPriceDetails {
  status: "ready" | "pending";
  fixed?: boolean;
  pending: { serviceId: string; title: string }[];
  travellers: BreakdownTraveller[];
  shares: BreakdownShare[];
  parts: { part: BreakdownPart; label: string; total: number; items: BreakdownItem[] }[];
  tripBeforeTax: number;
  taxes: BreakdownTax[];
  taxTotal: number;
  total: number;
  includedTaxNote?: string;
  tcs?: { ratePercent: number; base: number; amount: number; payable: number };
  optional: { serviceId: string; title: string; prices: { who: string; amount: number }[] | null }[];
  roundingNote: boolean;
}

export interface SellingRow {
  text: string;
  value: number;
  travellerIds: string[];
}
export interface SellingService extends Pick<BreakdownItem, "serviceId" | "part" | "title" | "when" | "detail" | "sharedEqually" | "coveredServiceIds"> {
  total: number;
  rows: SellingRow[];
}

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const format = createFormatters();
const rupees = (amount: number) => format.money(amount, { minimumFractionDigits: 0 });
const whole = (value: number) => Number.isSafeInteger(value) && value >= 0;

/** Round to an exact total, resolving equal fractions in input order. */
export function largestRemainder(cells: readonly number[], target: number): number[] | undefined {
  if (!whole(target) || cells.some((cell) => !Number.isFinite(cell) || cell < 0)) return;
  const rounded = cells.map((cell) => Math.floor(cell + 1e-7));
  const remaining = target - sum(rounded);
  if (remaining < 0 || remaining > rounded.length || Math.abs(sum(cells) - target) > 1e-6) return;
  const order = cells.map((cell, index) => ({ index, fraction: cell - rounded[index] }));
  order.sort((a, b) => Math.abs(b.fraction - a.fraction) < 1e-7 ? a.index - b.index : b.fraction - a.fraction);
  for (const { index } of order.slice(0, remaining)) rounded[index]++;
  return rounded;
}

export function splitAmount(total: number, weights: readonly number[]) {
  const weight = sum(weights);
  return largestRemainder(weights.map((value) => weight ? total * value / weight : 0), total);
}

function allocateItem(service: SellingService, travellers: BreakdownTraveller[]) {
  const { rows, total, ...item } = service;
  if (!whole(total) || !rows.length || rows.some((row) =>
    new Set(row.travellerIds).size !== row.travellerIds.length ||
    (row.value > 0 && (!row.travellerIds.length || row.travellerIds.some((id) => !travellers.some((person) => person.id === id))))
  )) return;
  const weights = travellers.map(({ id }) => rows.map((row) => row.travellerIds.includes(id) ? row.value / row.travellerIds.length : 0));
  const shares = largestRemainder(weights.map(sum), total);
  if (!shares) return;
  // Reconcile each rounded traveller share back into the service rows.
  const distributed = weights.map((values, index) => splitAmount(shares[index], values));
  if (distributed.some((values) => !values)) return;
  const publicRows = rows.map(({ text, travellerIds }, index): BreakdownRow => {
    const amounts = distributed.flatMap((values, i) => travellerIds.includes(travellers[i].id) ? [values![index]] : []);
    const kinds = new Set(travellers.filter(({ id }) => travellerIds.includes(id)).map(({ kind }) => kind));
    const [kind] = kinds;
    const each = amounts.length > 1 && amounts[0] > 0 && amounts.every((amount) => amount === amounts[0])
      ? rupees(amounts[0]) + " per " + (kinds.size === 1 ? kind : "traveller (" + amounts.length + ")")
      : undefined;
    return { text, travellerIds, amount: sum(amounts), each };
  });
  return { item: { ...item, total, rows: publicRows }, shares, plans: weights.map(sum) };
}

export function buildPriceBreakdown({
  travellers, services, tripBeforeTax, taxTotal, total, taxPercent, pending = [], optional = [],
  includedTaxNote, tcsPercent, fixed = false, complete = true, familyAllocation,
}: {
  travellers: BreakdownTraveller[];
  services: SellingService[];
  tripBeforeTax: number;
  taxTotal: number;
  total: number;
  taxPercent: number;
  pending?: PriceBreakdown["pending"];
  optional?: PriceBreakdown["optional"];
  includedTaxNote?: string;
  tcsPercent?: number;
  fixed?: boolean;
  complete?: boolean;
  familyAllocation?: {
    families: CustomerFamilyView[];
    byTraveller: ReadonlyMap<string, string>;
    billing: BillingMode;
  };
}): PriceBreakdown | undefined {
  if (!complete || pending.length) return {
    status: "pending", pending, travellers: [], shares: [], parts: [], optional: [],
    taxTotal: 0, tripBeforeTax: 0, total: 0, taxes: [], roundingNote: false,
  };
  if (![tripBeforeTax, taxTotal, total].every(whole) || tripBeforeTax + taxTotal !== total) return;
  const taxes: BreakdownTax[] = taxPercent ? [{
    id: "package-gst", label: "GST on your trip package (" + taxPercent + "%)",
    ratePercent: taxPercent, base: tripBeforeTax, amount: taxTotal,
  }] : [];
  if (taxTotal && !taxes.length) return;
  const tcsAmount = tcsPercent ? Math.round(total * tcsPercent / 100) : 0;
  const tcs = tcsPercent ? { ratePercent: tcsPercent, base: total, amount: tcsAmount, payable: total + tcsAmount } : undefined;
  if (optional.some(({ prices }) => prices?.some(({ amount }) => !whole(amount)))) return;
  const common = { status: "ready" as const, pending, tripBeforeTax, taxTotal, total, taxes, optional, tcs, includedTaxNote };
  const packageBreakdown = { ...common, fixed, travellers: [], shares: [], parts: [], roundingNote: false };
  if (fixed && !familyAllocation) return packageBreakdown;
  if (!travellers.length || new Set(travellers.map(({ id }) => id)).size !== travellers.length) return;

  const allocated = services.map((service) => allocateItem(service, travellers));
  if (allocated.some((value) => !value)) return;
  const items = allocated.flatMap((value) => value ? [value] : []);
  if (sum(items.map(({ item }) => item.total)) !== tripBeforeTax) return;
  const parts = (Object.keys(partLabels) as BreakdownPart[]).flatMap((part) => {
    const matches = items.filter(({ item }) => item.part === part).map(({ item }) => item);
    return matches.length ? [{ part, label: partLabels[part], total: sum(matches.map((item) => item.total)), items: matches }] : [];
  });
  const beforeTax = travellers.map((_, index) => sum(items.map(({ shares }) => shares[index])));
  const tax = splitAmount(taxTotal, beforeTax);
  if (!tax) return;
  const shares = travellers.map(({ id }, index): BreakdownShare => ({
    travellerId: id,
    parts: Object.fromEntries(parts.flatMap(({ part }) => {
      const value = sum(items.filter(({ item }) => item.part === part).map(({ shares }) => shares[index]));
      return value ? [[part, value]] : [];
    })),
    beforeTax: beforeTax[index], tax: tax[index], total: beforeTax[index] + tax[index],
  }));
  const roundingNote = shares.some((share, index) => shares.slice(index + 1).some((other, offset) => {
    const next = index + 1 + offset;
    const difference = Math.abs(share.total - other.total);
    return travellers[index].kind === travellers[next].kind && difference > 0 && difference <= (familyAllocation ? 2 : 1) &&
      items.every(({ plans }) => Math.abs(plans[index] - plans[next]) < 1e-7);
  }));
  const breakdown = { ...common, travellers, shares, parts, roundingNote };
  if (!familyAllocation) return breakdown;

  const { families, byTraveller, billing } = familyAllocation;
  const familyIds = new Set(families.map(({ id }) => id));
  if (familyIds.size !== families.length || shares.some(({ travellerId }) => !familyIds.has(byTraveller.get(travellerId) ?? ""))) return;
  const familyShares = families.map(({ id }): FamilyShare => {
    const members = shares.filter(({ travellerId }) => byTraveller.get(travellerId) === id);
    return {
      familyId: id,
      travellerIds: members.map(({ travellerId }) => travellerId),
      parts: Object.fromEntries(parts.map(({ part }) => [part, sum(members.map((member) => member.parts[part] ?? 0))])),
      beforeTax: sum(members.map((member) => member.beforeTax)),
      tax: sum(members.map((member) => member.tax)),
      total: sum(members.map((member) => member.total)),
    };
  });
  if (sum(familyShares.map(({ total }) => total)) !== total ||
      familyShares.some(({ parts, beforeTax }) => sum(Object.values(parts)) !== beforeTax)) return;
  const tcsByFamily = tcs && billing === "per-family" ? Object.fromEntries(familyShares.map(({ familyId, total }) =>
    [familyId, Math.round(tcs.ratePercent * total / 100)])) : undefined;
  const amount = tcsByFamily ? sum(Object.values(tcsByFamily)) : undefined;
  return {
    ...(fixed ? packageBreakdown : breakdown),
    families,
    familyShares: fixed ? familyShares.map((share) => ({ ...share, parts: {}, travellerIds: [] })) : familyShares,
    ...(tcs && amount !== undefined && { tcsByFamily, tcs: { ...tcs, amount, payable: total + amount } }),
  };
}

export function groupShares(breakdown: PriceBreakdown) {
  const groups = new Map<string, { people: BreakdownTraveller[]; share: BreakdownShare }>();
  breakdown.shares.forEach((share, index) => {
    const person = breakdown.travellers[index];
    if (person.kind === "infant" && !share.total) return;
    const key = JSON.stringify([person.kind, person.age, person.bed, person.roomNote, share.parts, share.tax]);
    const group = groups.get(key);
    if (group) group.people.push(person);
    else groups.set(key, { people: [person], share });
  });
  return [...groups.values()];
}
