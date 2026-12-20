/** The V4 · G supplier hotels, one rate card per supplier PDF. */
import type { Vendor } from "../../../supply/types";
import type { RateCardG } from "../rate-card-types";
import { emerald, lumino } from "./lumino";
import { blossom, wayanad } from "./seventh-wave";
import { woodberry } from "./udaan";
import {
  alpine, dekeling, himalayan, keepsa, khangChen, maitree, nirvana, olive, pride, tashiGakhil,
} from "./udaan-hotels";

/** All 15 supplier sheets, in the order the PDFs were supplied. */
const cards: readonly RateCardG[] = [
  woodberry, alpine, keepsa, pride, himalayan, nirvana, maitree, dekeling, khangChen, olive, tashiGakhil,
  wayanad, blossom, emerald, lumino,
];

/** Fresh copies, so callers may edit a card without touching the shared data. */
export function gRateCards(): RateCardG[] {
  return structuredClone(cards as RateCardG[]);
}

/** One vendor per hotel (stay role), located in the hotel's city. */
export function gVendors(): Vendor[] {
  return cards.map((card) => ({
    id: card.vendor.id,
    name: card.hotel.name,
    code: card.vendor.code,
    city: card.hotel.city,
    country: card.hotel.country,
    regionsServed: [card.hotel.region],
    contactName: card.vendor.name,
    phone: card.vendor.phone ?? "",
    email: card.vendor.email ?? "",
    categories: ["Hotel"],
    roles: ["stay"],
  }));
}
