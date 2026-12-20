/**
 * V4 · J hotel status on a stay: Not asked → Asked hotel → Confirmed / Declined / Alternative offered, each with
 * a date and an optional note, kept as a short history. Staff-only: customer pages never read `jHotels`.
 * A rate-card stay also mirrors the status onto G's `gStays` record so G's stay page agrees.
 */
import type { OperationalProposal } from "../l-types";
import type { HotelStatus as GHotelStatus } from "../v4g-ui/stay-record";

export type JHotelStatus = "not-asked" | "asked" | "confirmed" | "declined" | "alternative";

export const jHotelStatuses: { value: JHotelStatus; label: string; tone: "success" | "warning" | "danger" | "info" | "neutral"; description: string }[] = [
  { value: "not-asked", label: "Not asked", tone: "neutral", description: "Nobody has contacted the hotel yet." },
  { value: "asked", label: "Asked hotel", tone: "info", description: "Enquiry sent; waiting for the hotel's reply." },
  { value: "confirmed", label: "Confirmed", tone: "success", description: "The hotel confirmed rooms and rate." },
  { value: "declined", label: "Declined", tone: "danger", description: "The hotel can't take this stay. Pick another hotel." },
  { value: "alternative", label: "Alternative offered", tone: "warning", description: "The hotel offered different rooms, dates or rate." },
];
export const jStatusMeta = (status: JHotelStatus) => jHotelStatuses.find(({ value }) => value === status)!;

export interface JStatusEntry {
  status: JHotelStatus;
  /** ISO date the status applies from (staff may back-date a call). */
  on: string;
  /** When it was recorded. */
  at: string;
  note?: string;
}

export interface JHotelRecord {
  serviceId: string;
  /** `card:<id>` or `supplier:<id>` from the hotel directory. */
  hotelKey: string;
  hotelName: string;
  source: "rate-card" | "on-request";
  /** Price on request: the total the hotel quoted (staff only). Absent until they reply. */
  quotedTotal?: number;
  /** Staff note from the Add hotel modal. */
  note?: string;
  status: JHotelStatus;
  history: JStatusEntry[];
}

export interface JProposalDetails {
  /** V4 · J stays added through "Add hotel", by service id. */
  jHotels?: Record<string, JHotelRecord>;
}

const mirror: Record<JHotelStatus, GHotelStatus> = {
  "not-asked": "rate-matched", asked: "awaiting", confirmed: "confirmed", declined: "declined", alternative: "alternative",
};

/** The local calendar date (YYYY-MM-DD), not UTC: in IST, 00:00–05:30 would otherwise read as yesterday. */
export const today = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

export function setJHotelStatus(p: OperationalProposal, serviceId: string, status: JHotelStatus,
  { note = "", on, now = new Date().toISOString() }: { note?: string; on?: string; now?: string } = {}): OperationalProposal {
  const record = p.jHotels?.[serviceId];
  if (!record) return p;
  const entry: JStatusEntry = { status, on: on || today(new Date(now)), at: now, ...(note.trim() && { note: note.trim() }) };
  const g = p.gStays?.[serviceId];
  return {
    ...p,
    jHotels: { ...p.jHotels, [serviceId]: { ...record, status, history: [...record.history, entry] } },
    ...(g && { gStays: { ...p.gStays, [serviceId]: {
      ...g, status: mirror[status], statusAt: now, statusNote: note.trim() || undefined,
      history: [...g.history, { status: mirror[status], at: now, ...(note.trim() && { note: note.trim() }) }],
    } } }),
  };
}

/** Price on request: record the hotel's quoted total (or clear it). */
export function setJQuotedTotal(p: OperationalProposal, serviceId: string, quotedTotal: number | undefined): OperationalProposal {
  const record = p.jHotels?.[serviceId];
  if (!record || record.source !== "on-request") return p;
  return { ...p, jHotels: { ...p.jHotels, [serviceId]: { ...record, quotedTotal: quotedTotal && quotedTotal > 0 ? quotedTotal : undefined } } };
}

export function removeJHotel(p: OperationalProposal, serviceId: string): OperationalProposal {
  if (!p.jHotels?.[serviceId]) return p;
  const { [serviceId]: _removed, ...rest } = p.jHotels;
  return { ...p, jHotels: rest };
}
