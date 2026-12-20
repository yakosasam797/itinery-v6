import type { SupplyData } from "../../supply";
import { isVariantQ } from "../variant";
import type { JHotel } from "../v4j/hotel-directory";
import { lHotels } from "../v4l/library";
import { lStays } from "../v4l/stays";
import { qRajasthanHotels } from "./hotels";

function normalizedName(name: string) {
  return name.trim().replaceAll("’", "'").toLowerCase();
}

const practicalDemoCategories = [
  { name: "Pink Courtyard Haveli", city: "Jaipur", roomTypes: ["Premium Room"] },
  { name: "Amber View Palace", city: "Jaipur", roomTypes: ["Palace Deluxe", "Palace Suite"] },
];

export function findItineraryStay(name: string) {
  const key = normalizedName(name);
  const matches = (stay: { name: string }) => normalizedName(stay.name) === key;
  return (isVariantQ() ? qRajasthanHotels.find(matches) : undefined) ?? lStays.find(matches);
}

/** Offer only the room categories recorded for this property. */
export function hotelRoomTypes(
  hotel: { name: string; city: string; hotelKey?: string },
  supply?: SupplyData,
  directory: readonly JHotel[] = [],
): string[] {
  if (hotel.hotelKey?.startsWith("ls:own:")) return [];
  const name = normalizedName(hotel.name);
  const city = normalizedName(hotel.city).replace(/^alleppey$/, "alappuzha");
  const sameProperty = (entry: { name: string; city: string }) => normalizedName(entry.name) === name
    && normalizedName(entry.city).replace(/^alleppey$/, "alappuzha") === city;
  const suppliers = supply?.suppliers.filter((supplier) => supplier.kind === "stay" && sameProperty(supplier)) ?? [];
  const rooms = [
    ...directory.filter((entry) => sameProperty(entry)).flatMap(({ roomTypes }) => roomTypes.map(({ name }) => name)),
    ...suppliers.flatMap((supplier) => supplier.kind === "stay" ? supplier.roomTypes.map(({ name }) => name) : []),
    ...lHotels.filter(sameProperty).flatMap(({ roomTypes }) => roomTypes.map(({ name }) => name)),
    ...qRajasthanHotels.filter(sameProperty).flatMap(({ roomTypes }) => roomTypes),
    ...practicalDemoCategories.filter(sameProperty).flatMap(({ roomTypes }) => roomTypes),
  ];
  const choices = new Map<string, string>();
  for (const room of rooms) {
    const key = normalizedName(room);
    if (key && !choices.has(key)) choices.set(key, room.trim());
  }
  return [...choices.values()];
}
