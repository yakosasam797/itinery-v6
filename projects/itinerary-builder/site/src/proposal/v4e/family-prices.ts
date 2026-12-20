/**
 * V4 · E per-family prices. Families never pay separately (payment is for the whole trip); the
 * customer sees each family's price as a breakdown. A family's price is its own rooms plus its share of the shared costs:
 * - rooms: each room's occupancy charges go to the guests in it (`occupancy.ts`);
 * - transfers and vehicles: split by seats used (adults and children; infants ride free);
 * - activities and per-person services: the card's adult, child and infant rates, otherwise split per head;
 * - GST: the existing per-person logic. TCS is charged on the whole trip.
 * All of this is the existing price breakdown (`customer/price-breakdown.ts`), which rounds with the
 * largest-remainder method so the family amounts add up exactly to the trip total.
 */
import type { BreakdownPart } from "../customer/price-breakdown";
import { priceBreakdownFor } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { familiesOf } from "../v4b/families-model";

export interface FamilyPrice {
  familyId: string;
  name: string;
  travellerIds: string[];
  parts: Partial<Record<BreakdownPart, number>>;
  beforeTax: number;
  tax: number;
  /** Trip price for this family, GST included. Family totals add up to the trip total. */
  total: number;
  /** TCS on this family's share when families are billed separately: always 0 on E, where TCS is on the whole trip. */
  tcs: number;
}

export interface FamilyPrices {
  families: FamilyPrice[];
  total: number;
  tcs: number;
}

/** Each family's price for an option, or `undefined` while the option is still being priced. */
export function familyPrices(p: OperationalProposal, tierId?: string): FamilyPrices | undefined {
  const breakdown = priceBreakdownFor(p, tierId);
  if (!breakdown || breakdown.status !== "ready" || breakdown.fixed) return undefined;
  const names = new Map(familiesOf(p).map(({ id, name }) => [id, name]));
  const tcs = breakdown.tcs?.amount ?? 0;
  const families: FamilyPrice[] = breakdown.familyShares?.map((share) => ({
    familyId: share.familyId,
    name: names.get(share.familyId) ?? share.familyId,
    travellerIds: share.travellerIds,
    parts: share.parts,
    beforeTax: share.beforeTax,
    tax: share.tax,
    total: share.total,
    tcs: breakdown.tcsByFamily?.[share.familyId] ?? 0,
  })) ?? [{
    familyId: familiesOf(p)[0].id,
    name: familiesOf(p)[0].name,
    travellerIds: breakdown.travellers.map(({ id }) => id),
    parts: Object.fromEntries(breakdown.parts.map(({ part, total }) => [part, total])),
    beforeTax: breakdown.tripBeforeTax,
    tax: breakdown.taxTotal,
    total: breakdown.total,
    tcs,
  }];
  return { families, total: breakdown.total, tcs };
}

export function familyPrice(p: OperationalProposal, familyId: string, tierId?: string): FamilyPrice | undefined {
  return familyPrices(p, tierId)?.families.find((family) => family.familyId === familyId);
}
