/**
 * V4 · G "Test this rate card": the panel's state and its input to the resolver, kept apart from the UI so tests
 * can price exactly what the panel prices. The party starts as the designer's usual two families; dates start
 * early in the card's first season; the meal plan starts at CPAI when the card offers it.
 */
import { stayNights, type MealPlanCode, type RateCardG, type StayRequirement } from "../v4g";
import { labelledRooms, relabelRooms, roomErrors, type FamilyDraft, type RequestedRoom } from "./requirement";

const DAY = 86_400_000;
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
export const plural = (n: number, one: string, other = `${one}s`) => `${n} ${n === 1 ? one : other}`;

export interface TestDraft {
  checkIn?: string;
  checkOut?: string;
  mealPlan: MealPlanCode;
  families: FamilyDraft[];
  rooms: RequestedRoom[];
}

/** The designer's usual party: two families, four rooms. */
export function exampleParty(): Pick<TestDraft, "families" | "rooms"> {
  return {
    families: [{ id: "f1", name: "Family 1", requests: [] }, { id: "f2", name: "Family 2", requests: [] }],
    rooms: relabelRooms([
      { id: "f1r1", familyId: "f1", label: "", occupants: [
        { category: "adult", bed: "own" }, { category: "adult", bed: "own" }, { category: "child", age: 6, bed: "cnb" }] },
      { id: "f1r2", familyId: "f1", label: "", occupants: [{ category: "child", age: 13, bed: "own" }, { category: "child", age: 14, bed: "own" }] },
      { id: "f2r1", familyId: "f2", label: "", occupants: [
        { category: "adult", bed: "own" }, { category: "adult", bed: "own" }, { category: "child", age: 13, bed: "extra-bed" }] },
      { id: "f2r2", familyId: "f2", label: "", occupants: [{ category: "adult", bed: "own" }, { category: "child", age: 13, bed: "own" }] },
    ]),
  };
}

/** Two nights early in the card's first season (one night when the window is a single day). */
export function defaultDates(card: RateCardG): { checkIn: string; checkOut: string } {
  const window = card.seasons[0]?.windows[0] ?? card.validity;
  const length = daysBetween(window.from, window.to) + 1;
  const nights = Math.min(2, Math.max(1, length));
  const checkIn = addDays(window.from, Math.max(0, Math.min(9, length - nights)));
  return { checkIn, checkOut: addDays(checkIn, nights) };
}

export function exampleDraft(card: RateCardG): TestDraft {
  return { ...defaultDates(card), mealPlan: card.mealPlans.includes("CPAI") ? "CPAI" : card.mealPlans[0], ...exampleParty() };
}

/** The resolver's input for this panel. Special requests are never priced, so there are none. */
export function testRequirement(card: RateCardG, draft: TestDraft): StayRequirement {
  return {
    destination: card.hotel.city, checkIn: draft.checkIn ?? "", checkOut: draft.checkOut ?? "", mealPlan: draft.mealPlan,
    sameHotel: true, rooms: labelledRooms(draft), specialRequests: [],
  };
}

export function testErrors(draft: TestDraft): string[] {
  const errors: string[] = [];
  if (!draft.checkIn) errors.push("Pick a check-in date.");
  else if (!draft.checkOut) errors.push("Pick a check-out date.");
  else if (draft.checkOut <= draft.checkIn) errors.push("Check-out must be after check-in.");
  return [...errors, ...roomErrors(labelledRooms(draft))];
}

/** "2 nights · Normal", "1 Normal + 1 Peak", plus what the dates run into on this card. */
export function datesReport(card: RateCardG, checkIn: string, checkOut: string) {
  const nights = stayNights(checkIn, checkOut);
  const within = (night: string, span: { from: string; to: string }) => night >= span.from && night <= span.to;
  const groups: { name: string; tone: "season" | "none"; count: number }[] = [];
  for (const night of nights) {
    const season = card.seasons.find(({ windows }) => windows.some((w) => within(night, w)));
    const name = season?.name ?? "no rate";
    const group = groups.find((g) => g.name === name);
    if (group) group.count += 1;
    else groups.push({ name, tone: season ? "season" : "none", count: 1 });
  }
  const outside = nights.filter((night) => !within(night, card.validity)).length;
  const unpriced = card.unpriced.filter((span) => nights.some((night) => within(night, span)));
  const specials = card.specialSupplements.filter((s) => s.dates !== "not-stated" && nights.some((night) => (s.dates as { from: string; to: string }[]).some((d) => within(night, d))));
  const summary = groups.length === 1 ? `${plural(nights.length, "night")} · ${groups[0].name}` : groups.map((g) => `${g.count} ${g.name}`).join(" + ");
  return { nights: nights.length, summary, outside, unpriced, specials };
}

