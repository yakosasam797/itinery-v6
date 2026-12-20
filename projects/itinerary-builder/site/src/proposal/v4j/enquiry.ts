/**
 * V4 · J enquiry to a hotel: the same text goes to WhatsApp, email and the clipboard. It carries only what the
 * hotel needs to quote (hotel, dates, rooms by occupancy, meal plan). Never customer names, family names,
 * phone numbers, prices or notes.
 */
import { createFormatters } from "@paryatech/format";
import { isCivilDate } from "../../supply/dates";
import { mealPlanNames, type MealPlanCode, type RequestedRoom } from "../v4g";
import { roomSummary } from "../v4g-ui/requirement";
import { describeRoomOccupants, minorsOnlyRoom } from "../v4r/rooming";
import type { HotelContact } from "./hotel-directory";

export interface Enquiry {
  hotel: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: Pick<RequestedRoom, "occupants">[];
  roomType?: string;
  roomTypes?: (string | undefined)[];
  roomNumbers?: string[];
  roomAllocationPending?: boolean;
  mealPlan?: MealPlanCode | (string & {});
  quoteDetails?: boolean;
  /** The staff member who signs it. */
  from?: string;
  agency?: string;
}

const format = createFormatters();
/** "Mon, 12 May 2025" */
export const enquiryDate = (iso: string) => isCivilDate(iso) ? `${format.dayLabel(iso)} ${iso.slice(0, 4)}` : "To be confirmed";
const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;
export const quoteTermsRequest = "Please include any applicable taxes and fees, how long the rate is valid, and your cancellation terms.";

export function enquiryText(e: Enquiry): string {
  const meal = e.mealPlan && e.mealPlan in mealPlanNames ? mealPlanNames[e.mealPlan as MealPlanCode] : e.mealPlan;
  return [
    `Hello ${e.hotel} reservations,`,
    "",
    "Please share availability and your best rate for:",
    `Check-in: ${enquiryDate(e.checkIn)}`,
    `Check-out: ${enquiryDate(e.checkOut)}${e.nights > 0 ? ` (${plural(e.nights, "night")})` : ""}`,
    e.roomAllocationPending ? "Room allocation: to be confirmed" : `Rooms: ${plural(e.rooms.length, "room")}${e.roomType ? `, ${e.roomType}` : ""}`,
    ...e.rooms.map((room, index) => {
      const type = e.roomTypes?.[index];
      const number = e.roomNumbers?.[index] ?? `Room ${index + 1}`;
      const description = e.roomNumbers ? describeRoomOccupants(room.occupants) : roomSummary(room);
      const policy = e.roomNumbers && minorsOnlyRoom(room.occupants) ? ". Please confirm your policy for this room and the guardian arrangements you require." : "";
      return `  ${number}${type ? ` · ${type}` : ""}: ${description}${policy}`;
    }),
    ...(meal ? [`Meal plan: ${meal}`] : []),
    ...(e.quoteDetails ? ["", quoteTermsRequest] : []),
    "",
    "Thank you,",
    [e.from, e.agency].filter(Boolean).join(", ") || "Reservations team",
  ].join("\n");
}

/** Digits for wa.me and tel: "(91) 9555 033 033" → "919555033033"; a leading 0 or a bare 10-digit number gets India's 91. */
export function phoneDigits(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = "91" + digits;
  return digits;
}

/**
 * A phone as people read it, with its country code: "(91) 9555 033 033" → "+91 95550 33033". Indian numbers group
 * as 5 + 5 digits; other numbers keep their digits after the code. (@paryatech/format has no phone formatter yet.)
 */
export function phoneDisplay(phone: string): string {
  const digits = phoneDigits(phone);
  if (!digits) return phone.trim();
  if (digits.length === 12 && digits.startsWith("91")) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return `+${digits}`;
}

export interface ContactLinks {
  call?: string;
  whatsapp?: string;
  email?: string;
}

export function contactLinks(contact: HotelContact, text: string, subject: string): ContactLinks {
  const phone = contact.phones[0];
  const digits = phone ? phoneDigits(phone) : "";
  return {
    ...(digits && { call: `tel:+${digits}`, whatsapp: `https://wa.me/${digits}?text=${encodeURIComponent(text)}` }),
    ...(contact.email && { email: `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}` }),
  };
}

export const enquirySubject = (e: Pick<Enquiry, "hotel" | "checkIn" | "nights">) =>
  `Availability request: ${e.hotel}, ${enquiryDate(e.checkIn)}, ${plural(e.nights, "night")}`;
