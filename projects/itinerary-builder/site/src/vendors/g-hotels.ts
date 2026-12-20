/**
 * V4 · G: the 15 supplier hotels join the Vendors directory on G only. They live in memory (like E's example
 * hotels) and are never written to storage, so F and earlier see the same vendors as before.
 */
import { gRateCards, gVendors, type RateCardG } from "../proposal/v4g";
import type { SupplyData } from "../supply";
import type { VendorDetails } from "./model";

let cards: RateCardG[] | undefined;
/** One shared copy of the G cards for the vendor screens and the stay finder. */
export function gCards(): RateCardG[] {
  return (cards ??= gRateCards());
}
export const gCard = (id: string) => gCards().find((card) => card.id === id);
export const gCardsOf = (vendorId: string) => gCards().filter((card) => card.vendor.id === vendorId);
export const isGVendor = (id: string) => gCards().some((card) => card.vendor.id === id);

const merged = new WeakMap<SupplyData, SupplyData>();
export function withGHotels(data: SupplyData): SupplyData {
  const cached = merged.get(data);
  if (cached) return cached;
  const regions = new Map(gCards().map((card) => [card.vendor.id, card.hotel.region]));
  const extra: VendorDetails[] = gVendors()
    .filter(({ id }) => !data.vendors.some((vendor) => vendor.id === id))
    .map((vendor) => ({ ...vendor, type: "direct", state: regions.get(vendor.id), createdAt: "2026-11-26T09:00:00.000Z" }));
  const next = extra.length ? { ...data, vendors: [...data.vendors, ...extra] } : data;
  merged.set(data, next);
  return next;
}
