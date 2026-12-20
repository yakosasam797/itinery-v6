/**
 * V4 · M "Edit <kind>" (designer feedback 2026-11-28): every item added to a day can be edited from its ⋯ — swap the
 * place for another from the library or by hand, change its time, its name, line or photo. The item is replaced in
 * place on the same day: its id (and so its option membership, booking and pricing links) is kept, and its plan line
 * moves to its new time (an item without a time goes after the timed ones, as when it was added). Pure functions;
 * unit-tested in `v4m.test.ts`.
 */
import { migratedDayMedia } from "../customer/customer-data";
import type { DayPlanItem, PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { addEntry, insertByTime, serviceTypeOf, withPhoto, type LEntry } from "../v4l/l-day-model";
import type { FlightChoice } from "../v4l/l-flight-panel";
import type { LBooking } from "../v4l/l-proposal";
import type { LKind } from "../v4l/library";
import type { MKind } from "./m-timeline-model";

/** Which item an edit replaces: a place's plan line, or a service (with the plan line linked to it, if any). */
export interface EditTarget { lineId?: string; serviceId?: string }

/** The kinds "Edit" opens the add panel for (stays and flights have their own panels; notes edit in place). */
export const editableInPanel = (kind: MKind): kind is Exclude<LKind, "flight"> =>
  kind === "place" || kind === "activity" || kind === "meal" || kind === "transport";

/** "Edit place", "Edit activity"… — the ⋯ label for each kind. */
export const editLabel: Record<MKind, string> = {
  place: "Edit place", activity: "Edit activity", meal: "Edit meal", transport: "Edit transfer", flight: "Edit flight", stay: "Edit stay",
  note: "Edit note", "team-note": "Edit note",
};

/** The entry the edit panel starts from: what the row shows now. */
export function entryOf(day: Pick<PlannerDay, "plan" | "services">, kind: Exclude<LKind, "flight">, target: EditTarget): LEntry | undefined {
  const line = day.plan?.find(({ id }) => id === target.lineId);
  const service = day.services.find(({ id }) => id === (target.serviceId ?? line?.serviceId));
  if (kind === "place" && !service) {
    return line ? { kind, time: line.time, name: line.title, subtext: line.description, image: line.image ?? "" } : undefined;
  }
  if (!service) return undefined;
  return {
    kind, time: service.time ?? "", name: service.title, subtext: service.description,
    image: (kind === "transport" ? service.photo || service.image : service.image || service.photo) ?? "",
    price: service.price || undefined, vendor: service.vendorName, libraryId: service.inventoryItemId,
    ...(kind === "transport" && service.vehicle && { vehicleType: service.vehicle.type }),
  };
}

/** The time a plan line runs at: its own, or its service's. */
const timeOfLine = (day: Pick<PlannerDay, "services">, override?: { lineId: string; time: string }) => (item: DayPlanItem) =>
  override && item.id === override.lineId ? override.time
    : item.serviceId ? day.services.find(({ id }) => id === item.serviceId)?.time ?? "" : item.time;

/** Move one plan line to where its time puts it (notes stay where they are; untimed lines go after timed ones). */
function resort(day: PlannerDay, lineId: string, time: string): PlannerDay {
  const plan = day.plan ?? [];
  const line = plan.find(({ id }) => id === lineId);
  if (!line) return day;
  const rest = plan.filter(({ id }) => id !== lineId);
  const notes = rest.filter(({ note }) => note);
  const others = rest.filter(({ note }) => !note);
  const placed = insertByTime(others, { ...line, time }, timeOfLine(day, { lineId, time })).map((item) => item.id === lineId ? line : item);
  return { ...day, plan: [...placed, ...notes] };
}

/** Drop a day photo a place brought, unless another line still uses it. */
function dropPhoto(day: PlannerDay, src: string | undefined, lineId: string): PlannerDay {
  if (!src || day.plan?.some(({ id, image }) => id !== lineId && image === src)) return day;
  return { ...day, media: migratedDayMedia(day).filter((item) => item.src !== src) };
}

/**
 * Replace a place, activity, meal or transfer on its day with the edited entry. The line and service keep their ids;
 * a swapped library item brings its name, line, photo, supplier and price, a hand edit keeps the price it had.
 */
export function replaceEntry(day: PlannerDay, target: EditTarget, entry: LEntry, { costablePlace = false } = {}): { day: PlannerDay; lineId?: string; serviceId?: string } {
  const time = entry.time.trim();
  const name = entry.name.trim();
  const subtext = entry.subtext.trim();
  const image = entry.image?.trim() ?? "";
  const line = day.plan?.find(({ id }) => id === target.lineId);
  const service = day.services.find(({ id }) => id === (target.serviceId ?? line?.serviceId));
  if (entry.kind === "place" && !service) {
    if (!line) return { day };
    if (costablePlace) {
      const withoutLine = { ...dropPhoto(day, line.image, line.id), plan: day.plan?.filter(({ id }) => id !== line.id) };
      const added = addEntry(withoutLine, entry, { costablePlace });
      const plan = added.day.plan?.map((item) => item.id === added.lineId ? { ...item, id: line.id } : item);
      return { day: { ...added.day, plan }, lineId: line.id, serviceId: added.serviceId };
    }
    const next: DayPlanItem = { ...line, time, title: name, description: subtext, ...(image ? { image } : { image: undefined }) };
    if (!image) delete next.image;
    let edited: PlannerDay = { ...day, plan: day.plan!.map((item) => item.id === line.id ? next : item) };
    if (line.image !== (image || undefined)) edited = withPhoto(dropPhoto(edited, line.image, line.id), image, name);
    else if (line.image && line.title !== name)
      edited = { ...edited, media: migratedDayMedia(edited).map((item) => item.src === line.image ? { ...item, caption: name } : item) };
    return { day: resort(edited, line.id, time), lineId: line.id };
  }
  if (!service) return { day };
  const swapped = !!entry.libraryId && entry.libraryId !== service.inventoryItemId;
  const price = swapped ? entry.price ?? 0 : service.price;
  const next: Service = {
    ...service, type: entry.kind === "place" ? "Place" : serviceTypeOf[entry.kind], title: name, description: subtext, time,
    ...(entry.kind === "transport" ? { photo: image || undefined, image: "" } : { image }),
    vendorName: entry.vendor || (swapped ? undefined : service.vendorName),
    inventoryItemId: entry.libraryId || undefined,
    ...(swapped && { price, cost: price, pricePending: !(price > 0) }),
  };
  if (!next.vendorName) delete next.vendorName;
  if (!next.inventoryItemId) delete next.inventoryItemId;
  if (entry.kind === "transport" && entry.vehicleType !== undefined) {
    const type = entry.vehicleType.trim();
    if (type) next.vehicle = type === service.vehicle?.type ? service.vehicle : { type, seats: 0, bags: 0 };
    else delete next.vehicle;
  }
  if (entry.kind === "transport" && !next.photo) delete next.photo;
  const edited: PlannerDay = { ...day, services: day.services.map((item) => item.id === service.id ? next : item) };
  const linkedLine = line ?? day.plan?.find(({ serviceId }) => serviceId === service.id);
  return { day: linkedLine ? resort(edited, linkedLine.id, time) : edited, lineId: linkedLine?.id, serviceId: service.id };
}

/** The flight form's values for a flight on the itinerary ("Bengaluru → Jaipur", "IndiGo 6E 2131 · Lands 08:50"). */
export function flightChoiceOf(service: Pick<Service, "title" | "description" | "time">, dayId: string, booking?: LBooking): FlightChoice {
  const [from = "", to = ""] = service.title.split("→").map((part) => part.trim());
  const parts = service.description.split("·").map((part) => part.trim()).filter(Boolean);
  const lands = parts.find((part) => /^Lands \d{2}:\d{2}$/.test(part));
  return {
    dayId, from, to, departs: service.time ?? "", arrives: lands ? lands.slice("Lands ".length) : "",
    flight: parts.filter((part) => part !== lands).join(" · "), booking: booking ?? { booked: false },
  };
}

/**
 * Save an edited flight: same service id, new route, times and flight number, its booking, and — when the date
 * changed — moved to that day, in time order there.
 */
export function replaceFlight(
  p: OperationalProposal, serviceId: string, choice: FlightChoice,
  make: (choice: FlightChoice, id: string) => Service, saveBooking = true,
): OperationalProposal {
  const from = p.days.find(({ services }) => services.some(({ id }) => id === serviceId));
  if (!from) return p;
  const old = from.services.find(({ id }) => id === serviceId)!;
  const next: Service = { ...old, ...make(choice, serviceId), price: old.price, cost: old.cost };
  const days = p.days.map((day) => {
    if (day.id === from.id && day.id === choice.dayId) {
      const edited = { ...day, services: day.services.map((s) => s.id === serviceId ? next : s) };
      const line = day.plan?.find((item) => item.serviceId === serviceId);
      return line ? resort(edited, line.id, next.time ?? "") : edited;
    }
    if (day.id === from.id) return { ...day, services: day.services.filter(({ id }) => id !== serviceId), plan: day.plan?.filter((item) => item.serviceId !== serviceId) };
    if (day.id === choice.dayId) {
      const line: DayPlanItem = from.plan?.find((item) => item.serviceId === serviceId) ?? { id: `${serviceId}-line`, time: "", title: "", description: "", serviceId };
      const withService = { ...day, services: [...day.services, next], plan: [...(day.plan ?? []), line] };
      return resort(withService, line.id, next.time ?? "");
    }
    return day;
  });
  if (!saveBooking) return { ...p, days };
  const bookings = { ...p.lBookings, [serviceId]: { booked: choice.booking.booked, ...(choice.booking.booked && choice.booking.confirmation?.trim() && { confirmation: choice.booking.confirmation.trim() }) } };
  return { ...p, days, lBookings: bookings };
}
