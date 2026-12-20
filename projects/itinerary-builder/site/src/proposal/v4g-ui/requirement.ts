/**
 * V4 · G stay requirement as staff describe it in "Find a stay": where, when, which meal plan, and the rooms
 * grouped by family with every occupant's bed. The draft keeps the check-in day and nights (the dates follow
 * from the itinerary); `toStayRequirement` turns it into the finder's `StayRequirement`. Nothing here prices.
 */
import { dateAt } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import type {
  MealPlanCode, OccupantBed, RequestedRoom, RoomOccupant, SpecialRequest, SpecialRequestKind, StayRequirement, TravellerCategory,
} from "../v4g";

export type { MealPlanCode, OccupantBed, RequestedRoom, RoomOccupant, SpecialRequest, SpecialRequestKind, TravellerCategory };

export interface FamilyDraft {
  id: string;
  name: string;
  /** Requests for all of this family's rooms ("rooms near each other"). */
  requests: SpecialRequest[];
}

export interface StayRequirementDraft {
  destination: string;
  /** The check-in day; check-in and check-out dates follow from the proposal's start. */
  dayId: string;
  nights: number;
  mealPlan: MealPlanCode;
  sameHotel: boolean;
  families: FamilyDraft[];
  rooms: RequestedRoom[];
}

export const mealPlans: { value: MealPlanCode; label: string; description: string }[] = [
  { value: "EPAI", label: "EPAI", description: "Room only" },
  { value: "CPAI", label: "CPAI", description: "Breakfast" },
  { value: "MAPAI", label: "MAPAI", description: "Breakfast and dinner" },
  { value: "APAI", label: "APAI", description: "All meals" },
];

export const bedChoices: { value: OccupantBed; label: string; short: string }[] = [
  { value: "own", label: "Own bed", short: "own bed" },
  { value: "extra-bed", label: "Extra bed", short: "extra bed" },
  { value: "cnb", label: "No bed (CNB)", short: "CNB" },
  { value: "shares", label: "Shares a bed", short: "shares a bed" },
];

export const categoryChoices: { value: TravellerCategory; label: string }[] = [
  { value: "adult", label: "Adult" },
  { value: "child", label: "Child" },
  { value: "infant", label: "Infant" },
];

export const requestKinds: { value: SpecialRequestKind; label: string; scope: "family" | "room" }[] = [
  { value: "nearby", label: "Rooms near each other", scope: "family" },
  { value: "adjoining", label: "Adjoining rooms", scope: "family" },
  { value: "connecting", label: "Connecting rooms", scope: "family" },
  { value: "bed-config", label: "Bed configuration", scope: "room" },
  { value: "floor", label: "Floor", scope: "room" },
  { value: "accessibility", label: "Accessibility", scope: "room" },
  { value: "other", label: "Note", scope: "room" },
];

export const requestLabel = (request: Pick<SpecialRequest, "kind" | "note">) =>
  (requestKinds.find(({ value }) => value === request.kind)?.label ?? "Request") + (request.note ? ": " + request.note : "");

export function stayDates(p: Pick<OperationalProposal, "start" | "days">, draft: Pick<StayRequirementDraft, "dayId" | "nights">) {
  const index = Math.max(0, p.days.findIndex(({ id }) => id === draft.dayId));
  return { index, checkIn: dateAt(p.start, index), checkOut: dateAt(p.start, index + draft.nights) };
}

/** How many nights the itinerary stays in this place from this day: consecutive days at the same location. */
export function nightsAt(p: Pick<OperationalProposal, "days">, dayId: string): number {
  const index = p.days.findIndex(({ id }) => id === dayId);
  if (index < 0) return 1;
  const place = p.days[index].location.trim().toLowerCase();
  let nights = 1;
  while (index + nights < p.days.length - 1 && p.days[index + nights].location.trim().toLowerCase() === place) nights++;
  return nights;
}

const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;

/** "10 travellers · 2 families · 4 rooms" */
export function requirementSummary(draft: Pick<StayRequirementDraft, "rooms">): string {
  const travellers = draft.rooms.reduce((sum, room) => sum + room.occupants.length, 0);
  const families = new Set(draft.rooms.map(({ familyId }) => familyId)).size;
  return [plural(travellers, "traveller"), families > 1 && plural(families, "family", "families"), plural(draft.rooms.length, "room")]
    .filter(Boolean).join(" · ");
}

/** A traveller of 12+ saved as a child reads as "12+" because rate cards price them apart from children. */
export const isTeen = (o: Pick<RoomOccupant, "category" | "age">) => o.category === "child" && (o.age ?? 0) >= 12;

export function occupantLabel(o: Pick<RoomOccupant, "category" | "age">): string {
  if (o.category === "adult") return "Adult";
  if (isTeen(o)) return `Traveller 12+ (${o.age})`;
  return `${o.category === "child" ? "Child" : "Infant"}${o.age !== undefined ? ", " + o.age : ""}`;
}

/** "2 adults + 1 child (6, CNB)" */
export function roomSummary(room: Pick<RequestedRoom, "occupants">): string {
  const groups = new Map<string, RoomOccupant[]>();
  for (const occupant of room.occupants) {
    const key = isTeen(occupant) ? "teen" : occupant.category;
    groups.set(key, [...(groups.get(key) ?? []), occupant]);
  }
  const nouns: Record<string, [string, string]> = {
    adult: ["adult", "adults"], teen: ["traveller 12+", "travellers 12+"], child: ["child", "children"], infant: ["infant", "infants"],
  };
  return [...groups].map(([key, list]) => {
    const detail = list.map((o) => [key !== "adult" && o.age !== undefined ? String(o.age) : "",
      o.bed !== "own" ? bedChoices.find(({ value }) => value === o.bed)!.short : ""].filter(Boolean).join(", ")).filter(Boolean);
    return `${list.length} ${nouns[key][list.length === 1 ? 0 : 1]}${detail.length ? ` (${detail.join("; ")})` : ""}`;
  }).join(" + ") || "No one yet";
}

export const defaultBed = (category: TravellerCategory, age?: number): OccupantBed =>
  category === "infant" ? "shares" : category === "child" && age !== undefined && age < 5 ? "shares" : "own";

/** Problems with the rooms that stop pricing: every room needs someone, and children and infants need an age. */
export function roomErrors(rooms: readonly RequestedRoom[]): string[] {
  const errors: string[] = [];
  if (!rooms.length) errors.push("Add at least one room.");
  rooms.forEach((room) => {
    if (!room.occupants.length) errors.push(`${room.label} has no one in it.`);
    if (room.occupants.some((o) => o.category !== "adult" && (o.age === undefined || !Number.isInteger(o.age) || o.age < 0)))
      errors.push(`Enter every child's age in ${room.label.toLowerCase()}.`);
    if (room.occupants.some((o) => o.category === "infant" && (o.age ?? 0) > 1)) errors.push(`Infants are under 2 (${room.label.toLowerCase()}).`);
    if (room.occupants.some((o) => o.category === "child" && (o.age ?? 0) > 17)) errors.push(`Travellers of 18 and over are adults (${room.label.toLowerCase()}).`);
  });
  return errors;
}

/** Problems that stop the search. Ages are required for children and infants. */
export function requirementErrors(draft: StayRequirementDraft): string[] {
  const errors: string[] = [];
  if (!draft.destination.trim()) errors.push("Enter a destination.");
  if (!Number.isInteger(draft.nights) || draft.nights < 1) errors.push("A stay needs at least one night.");
  return [...errors, ...roomErrors(draft.rooms)];
}

/** Rooms as the resolver reads them: labels carry the family ("Bose family room 2: …") and each guest's label. */
export function labelledRooms(draft: Pick<StayRequirementDraft, "families" | "rooms">): RequestedRoom[] {
  return draft.rooms.map((room) => {
    const family = draft.families.length > 1 ? draft.families.find(({ id }) => id === room.familyId)?.name : undefined;
    return { ...room, label: family ? `${family} ${room.label.toLowerCase()}` : room.label,
      occupants: room.occupants.map((o) => ({ ...o, label: occupantLabel(o) })) };
  });
}

/** The finder's input: dates from the itinerary, family requests applied to each family's rooms. */
export function toStayRequirement(p: Pick<OperationalProposal, "start" | "days">, draft: StayRequirementDraft): StayRequirement {
  const { checkIn, checkOut } = stayDates(p, draft);
  return {
    destination: draft.destination.trim(),
    checkIn,
    checkOut,
    mealPlan: draft.mealPlan,
    sameHotel: draft.sameHotel,
    // Room labels carry the family, so the finder's notes read "Bose family room 2: …".
    rooms: labelledRooms(draft),
    specialRequests: draft.families.flatMap((family) => family.requests.map((request) => ({
      ...request, roomIds: draft.rooms.filter(({ familyId }) => familyId === family.id).map(({ id }) => id),
    }))),
  };
}

/** Rename rooms "Room 1", "Room 2" within each family after an add or remove. */
export function relabelRooms(rooms: RequestedRoom[]): RequestedRoom[] {
  const seen = new Map<string | undefined, number>();
  return rooms.map((room) => {
    const n = (seen.get(room.familyId) ?? 0) + 1;
    seen.set(room.familyId, n);
    return { ...room, label: `Room ${n}` };
  });
}

/** Pre-fill from a saved requirement, else the proposal's families and room plan; an unassigned party becomes one room per family. */
export function requirementFromProposal(p: OperationalProposal, dayId: string): StayRequirementDraft {
  const day = p.days.find(({ id }) => id === dayId) ?? p.days[0];
  const saved = p.stayRequirements?.find((draft) => draft.dayId === day.id);
  if (saved) return structuredClone(saved);
  const l = p.l;
  const families: FamilyDraft[] = (l?.families?.length ? l.families : [{ id: "party", name: p.client || "Travellers" }])
    .map(({ id, name }) => ({ id, name, requests: [] }));
  const travellers = l?.travellers ?? [];
  const byId = new Map(travellers.map((t) => [t.id, t]));
  const occupant = (id: string, bed?: "With bed" | "Without bed", exact?: OccupantBed): RoomOccupant | undefined => {
    const t = byId.get(id);
    if (!t) return undefined;
    const category = t.category.toLowerCase() as TravellerCategory;
    const age = category === "adult" ? undefined : t.age;
    // V4 · H rooms carry each guest's exact bed; older rooms only know with or without bed.
    return { travellerId: t.id, category, age, bed: exact ?? (category === "child" && bed === "Without bed" ? "cnb" : defaultBed(category, age)) };
  };
  let rooms: RequestedRoom[] = (l?.rooms ?? []).map((room) => ({
    id: room.id,
    familyId: room.familyId ?? families[0].id,
    label: "",
    occupants: room.travellerIds.flatMap((id) => occupant(id, room.childBeds[id], room.beds?.[id]) ?? []),
  })).filter(({ occupants }) => occupants.length);
  if (!rooms.length && travellers.length)
    rooms = families.map((family) => ({ id: "room-" + family.id, familyId: family.id, label: "",
      occupants: travellers.filter((t) => (t.familyId ?? families[0].id) === family.id).flatMap((t) => occupant(t.id) ?? []) }))
      .filter(({ occupants }) => occupants.length);
  return {
    destination: day.location,
    dayId: day.id,
    nights: nightsAt(p, day.id),
    mealPlan: "CPAI",
    sameHotel: true,
    families,
    rooms: relabelRooms(rooms),
  };
}

let sequence = 0;
export const draftId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(sequence++).toString(36)}`;
