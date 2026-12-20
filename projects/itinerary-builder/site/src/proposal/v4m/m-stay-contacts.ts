/**
 * V4 · M hotel contacts for the stays library (designer feedback 2026-11-28: “option to contact hotel”). Demo seed:
 * the hotels and numbers are invented, like the stays library itself. A hotel added by hand has no contact yet, so
 * Contact offers Copy enquiry only. Staff only.
 */
import type { HotelContact } from "../v4j/hotel-directory";
import type { LStay } from "../v4l/stays";

const contacts: Record<string, HotelContact> = {
  "ls:pink-courtyard": { name: "Front desk", phones: ["(91) 98141 01284"], email: "stay@pinkcourtyard.example" },
  "ls:amber-view": { name: "Reservations", phones: ["(91) 98141 02467"], email: "reservations@amberview.example" },
  "ls:bapu-bazaar-inn": { name: "Front desk", phones: ["(91) 98141 00612"] },
  "ls:ghatside": { name: "Reservations", phones: ["(91) 98294 01908"], email: "hello@ghatside.example" },
  "ls:pichola-terrace": { name: "Reservations", phones: ["(91) 98294 03792"], email: "book@picholaterrace.example" },
  "ls:blue-lanes": { name: "Front desk", phones: ["(91) 98291 00980"], email: "stay@bluelanes.example" },
  "ls:fort-view": { name: "Owner", phones: ["(91) 98291 00540"] },
  "ls:lake-ghats": { name: "Reservations", phones: ["(91) 98145 00702"], email: "stay@lakeghats.example" },
  "ls:desert-gate": { name: "Reservations", phones: ["(91) 98145 01150"], email: "reservations@desertgate.example" },
};

/** A listed hotel without a seeded contact gets an invented reservations line from its review count. */
export function stayContact(stay: Pick<LStay, "key" | "custom" | "reviews" | "directoryHotel">): HotelContact {
  if (stay.directoryHotel) return stay.directoryHotel.contact;
  if (stay.custom) return { phones: [] };
  return contacts[stay.key] ?? { name: "Reservations", phones: [`(91) 98400 0${String(stay.reviews % 10000).padStart(4, "0")}`] };
}
