/**
 * V4 · J hotel directory for the simple "Add hotel" modal: every hotel staff can add, searchable by name.
 * Two sources: the 15 G rate-card hotels (priced by the G resolver) and the stay suppliers already in Vendors
 * (no G rate card, so they start as "Price on request"). Contacts come from the vendor record.
 */
import type { MealPlanCode, RateCardG } from "../v4g";
import type { SupplyData } from "../../supply/types";

export interface HotelContact {
  /** Who answers, e.g. "Udaan Hotels & Resorts reservations". */
  name?: string;
  /** Phone numbers exactly as the vendor record prints them. */
  phones: string[];
  email?: string;
}

export interface JHotel {
  /** Stable key: `card:<id>` for a rate card, `supplier:<id>` for a Vendors stay. */
  key: string;
  name: string;
  city: string;
  region?: string;
  /** "Resort", "Hotel", "Cottages"…, or "4★" when the supplier records stars. */
  category: string;
  card?: RateCardG;
  vendorId?: string;
  vendorName?: string;
  contact: HotelContact;
  roomTypes: { id: string; name: string }[];
  mealPlans: MealPlanCode[];
}

export const allMealPlans: MealPlanCode[] = ["EPAI", "CPAI", "MAPAI", "APAI"];

/** "Breakfast (CPAI)" → short chip labels as staff say them. */
export const mealPlanShort: Record<MealPlanCode, string> = { EPAI: "EP", CPAI: "CP", MAPAI: "MAP", APAI: "AP" };

function categoryOf(name: string): string {
  if (/\bresort\b/i.test(name)) return "Resort";
  if (/\bvillage\b|cottage/i.test(name)) return "Cottages";
  if (/\bsuites?\b/i.test(name)) return "Suites";
  if (/\bdwellings?\b|\binn\b/i.test(name)) return "Boutique stay";
  return "Hotel";
}

/** Splits "09526528444 | 09526527111" into the numbers the sheet prints. */
export function splitPhones(value?: string): string[] {
  return (value ?? "").split(/[|,/]/).map((part) => part.trim()).filter((part) => /\d{6,}/.test(part.replace(/\D/g, "")));
}

function mealCode(name: string): MealPlanCode | undefined {
  const code = name.trim().toUpperCase().match(/^(EP|CP|MAP|AP)/)?.[1];
  return code ? (`${code}AI` as MealPlanCode) : undefined;
}

export function cardHotel(card: RateCardG): JHotel {
  return {
    key: `card:${card.id}`,
    name: card.hotel.name,
    city: card.hotel.city,
    region: card.hotel.region,
    category: categoryOf(card.hotel.name),
    card,
    vendorId: card.vendor.id,
    vendorName: card.vendor.name,
    contact: { name: `${card.vendor.name} reservations`, phones: splitPhones(card.vendor.phone), email: card.vendor.email || undefined },
    roomTypes: card.roomTypes.map(({ id, name }) => ({ id, name })),
    mealPlans: card.mealPlans,
  };
}

/** Stay suppliers from Vendors (each is one hotel), with the linked vendor's contact. */
export function supplierHotels(data: Pick<SupplyData, "vendors" | "suppliers" | "links">): JHotel[] {
  return data.suppliers.flatMap((supplier) => {
    if (supplier.kind !== "stay") return [];
    const vendor = data.links.filter(({ supplierId }) => supplierId === supplier.id)
      .map(({ vendorId }) => data.vendors.find(({ id }) => id === vendorId)).find(Boolean);
    const meals = [...new Set(supplier.mealPlans.flatMap(({ name }) => mealCode(name) ?? []))];
    return [{
      key: `supplier:${supplier.id}`,
      name: supplier.name,
      city: supplier.city,
      category: supplier.starRating ? `${supplier.starRating}★` : categoryOf(supplier.name),
      vendorId: vendor?.id,
      vendorName: vendor?.name,
      contact: { name: vendor?.contactName || vendor?.name, phones: splitPhones(vendor?.phone), email: vendor?.email || undefined },
      roomTypes: supplier.roomTypes.map(({ id, name }) => ({ id, name })),
      mealPlans: meals.length ? allMealPlans.filter((code) => meals.includes(code)) : allMealPlans,
    }];
  });
}

/** Rate-card hotels first (they price), then Vendors stays; a Vendors stay with a rate-card hotel's name is dropped. */
export function hotelDirectory(cards: readonly RateCardG[], supply?: Pick<SupplyData, "vendors" | "suppliers" | "links">): JHotel[] {
  const priced = cards.map(cardHotel);
  const names = new Set(priced.map(({ name }) => normalise(name)));
  const others = supply ? supplierHotels(supply).filter(({ name }) => !names.has(normalise(name))) : [];
  return [...priced, ...others];
}

const normalise = (value: string) => value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Name search across every hotel. Every word must appear in the name (or the city). Hotels in the day's city
 * come first, then names that start with the query, then A–Z. An empty query lists the day's city first.
 */
export function searchHotels(hotels: readonly JHotel[], query: string, city = ""): JHotel[] {
  const words = normalise(query).split(" ").filter(Boolean);
  const place = normalise(city);
  const inCity = (hotel: JHotel) => !!place && [hotel.city, hotel.region ?? ""].some((value) => normalise(value) === place);
  const startsWith = (hotel: JHotel) => !!words.length && normalise(hotel.name).startsWith(words.join(" "));
  return hotels
    .filter((hotel) => {
      const haystack = `${normalise(hotel.name)} ${normalise(hotel.city)}`;
      return words.every((word) => haystack.includes(word));
    })
    .sort((a, b) => Number(inCity(b)) - Number(inCity(a)) || Number(startsWith(b)) - Number(startsWith(a)) || a.name.localeCompare(b.name));
}

export const isInCity = (hotel: JHotel, city: string) =>
  !!city.trim() && [hotel.city, hotel.region ?? ""].some((value) => normalise(value) === normalise(city));
