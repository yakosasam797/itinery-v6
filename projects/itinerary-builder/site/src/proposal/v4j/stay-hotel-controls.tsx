/**
 * V4 · J controls on every stay (itinerary row, Stays section): Contact and the hotel status chip. Staff-only.
 * One status per hotel booking, in J's vocabulary: stays added through J's "Add hotel" keep their record, G
 * "Find a stay" stays read their G status in J's words, and any other stay starts as "Not asked".
 */
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { dateAt } from "../direction-model";
import type { HotelStatus as GHotelStatus } from "../v4g-ui/stay-record";
import { stayDetails } from "../v4-itinerary";
import type { MealPlanCode } from "../v4g";
import { HotelContactButton } from "./hotel-contact";
import { HotelStatusButton } from "./hotel-status-control";
import { setJHotelStatus, today, type JHotelRecord, type JHotelStatus } from "./hotel-status";
import type { JHotel } from "./hotel-directory";
import type { Enquiry } from "./enquiry";
import "./v4j.css";

/** G's status in J's words, so a stay never shows two vocabularies. */
const fromG: Record<GHotelStatus, JHotelStatus> = {
  "rate-matched": "not-asked", awaiting: "asked", confirmed: "confirmed", declined: "declined", alternative: "alternative",
};

/** The J record for a stay. A G stay reads its G status; any other stay starts as "Not asked". */
export function jRecordFor(p: OperationalProposal, service: Service): JHotelRecord | undefined {
  const record = p.jHotels?.[service.id];
  if (record) return record;
  const g = p.gStays?.[service.id];
  if (g) return { serviceId: service.id, hotelKey: `card:${g.offer.hotel.cardId}`, hotelName: g.offer.hotel.name, source: "rate-card",
    status: fromG[g.status], history: g.history.map((entry) => ({ status: fromG[entry.status], on: today(new Date(entry.at)), at: entry.at, note: entry.note })) };
  if (service.type !== "Stay") return undefined;
  return { serviceId: service.id, hotelKey: "", hotelName: service.title, source: "rate-card", status: "not-asked", history: [] };
}

/** Records a status, creating the J record for a G stay first. */
export function withJStatus(p: OperationalProposal, service: Service, status: JHotelStatus,
  options?: { note?: string; on?: string; now?: string }) {
  const record = jRecordFor(p, service);
  if (!record) return p;
  const base = p.jHotels?.[service.id] ? p : { ...p, jHotels: { ...p.jHotels, [service.id]: record } };
  return setJHotelStatus(base, service.id, status, options);
}

export function stayEnquiry(p: OperationalProposal, service: Service): Enquiry | undefined {
  const requirement = p.gStays?.[service.id]?.requirement ?? p.stayRequirements?.find(({ dayId }) =>
    p.days.find(({ id }) => id === dayId)?.services.some(({ id }) => id === service.id));
  // A stay without customer details (e.g. an older or imported one) asks for its check-in night and length.
  const checkInIndex = p.days.findIndex(({ services }) => services.some(({ id }) => id === service.id));
  const fallback = () => {
    if (checkInIndex < 0) return undefined;
    const { nights, rooms } = stayDetails(p, service);
    return { checkIn: dateAt(p.start, checkInIndex), checkOut: dateAt(p.start, checkInIndex + nights), rooms, roomType: "", mealPlan: "" };
  };
  const stay = service.customerStay ?? fallback();
  if (!stay) return undefined;
  const nights = Math.max(1, Math.round((Date.parse(stay.checkOut) - Date.parse(stay.checkIn)) / 86_400_000));
  return {
    hotel: service.title, checkIn: stay.checkIn, checkOut: stay.checkOut, nights,
    rooms: requirement?.rooms ?? Array.from({ length: stay.rooms }, () => ({ occupants: [] })),
    roomType: stay.roomType || undefined, mealPlan: ((requirement?.mealPlan ?? stay.mealPlan) || undefined) as MealPlanCode | undefined, from: p.operations?.owner,
  };
}

export function StayHotelControls({ proposal: p, service, hotels, onPatch, disabled }: {
  proposal: OperationalProposal;
  service: Service;
  /** The hotel directory (`useHotelDirectory()`), for the contact. */
  hotels: readonly JHotel[];
  onPatch: (proposal: OperationalProposal, event: string) => void;
  disabled?: boolean;
}) {
  const record = jRecordFor(p, service);
  const enquiry = stayEnquiry(p, service);
  if (!record || !enquiry) return null;
  const hotel = hotels.find(({ key }) => key === record.hotelKey)
    ?? hotels.find(({ name }) => name === service.title);
  const markAsked = () => onPatch(withJStatus(p, service, "asked", { note: "Enquiry sent" }), `Asked ${service.title}`);
  return <span className="j-stay-controls">
    <HotelStatusButton record={record} disabled={disabled}
      onChange={(status, { on, note }) => onPatch(withJStatus(p, service, status, { on, note }), `Hotel status: ${service.title}`)} />
    <HotelContactButton hotelName={service.title} contact={hotel?.contact ?? { phones: [] }} enquiry={enquiry} size="xs"
      asked={record.status !== "not-asked"} onAsked={markAsked} disabled={disabled} />
  </span>;
}
