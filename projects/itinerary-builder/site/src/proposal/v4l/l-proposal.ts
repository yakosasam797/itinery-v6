/**
 * V4 · L additions to the saved proposal. All optional and additive: earlier versions ignore them, and none of them
 * reach the customer document (`publicDocument` copies only the fields it names).
 */

/** What the customer asked us to arrange (New proposal → Services needed). Requirements, not bookings. */
export type LService = "flights" | "hotels" | "transfers" | "activities";
export const lServices: { value: LService; label: string; description: string }[] = [
  { value: "flights", label: "Flights", description: "We book the flights" },
  { value: "hotels", label: "Hotels", description: "Where they stay" },
  { value: "transfers", label: "Transfers", description: "Cars and drivers" },
  { value: "activities", label: "Activities", description: "Tours and tickets" },
];

/** A stay staff have already booked (Add hotel → Booked? Yes), or one that still needs booking (No). Staff only. */
export interface LBooking {
  booked: boolean;
  /** Optional confirmation number when booked. */
  confirmation?: string;
}

export interface LProposalDetails {
  /** False while the rooms are not decided (New proposal → Rooms: Not decided yet). Absent = planned. */
  lRoomsPlanned?: boolean;
  lServicesNeeded?: LService[];
  /** Add hotel → Booked? by stay service id. */
  lBookings?: Record<string, LBooking>;
  /** Notes tab: a staff-only note per day, by day id. Never shown to the customer. */
  lStaffNotes?: Record<string, string>;
}
