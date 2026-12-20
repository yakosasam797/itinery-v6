/**
 * V4 · H "New proposal" page model: the families (with optional rooms) and the planned route that staff enter
 * before the proposal exists, and the pure functions that turn them into the E/G proposal model:
 * `l.families`, `l.travellers` (family names only, no per-traveller names), `l.rooms` (with each guest's bed,
 * which "Find a stay" reads) and the itinerary days generated from the route.
 * Nothing here touches storage or the DOM, so it is unit-tested directly.
 */
import { newDay, type PlannerDay, type ProposalRoute } from "../direction-model";
import { details, partyPatch } from "../l-model";
import type { AssignedRoom, OperationalProposal, Traveller } from "../l-types";
import { uid } from "../model";
import { routeLocations } from "../proposal-route-model";
import { countParty } from "../v4b/families-model";
import type { OccupantBed } from "../v4g";

export type { OccupantBed };

/** A child or infant. Ages are required: rate cards price children by age. */
export interface YoungTraveller {
  id: string;
  age: number | null;
  /** The room in this family's split, when the family has rooms. */
  roomId?: string;
  bed: OccupantBed;
}

export interface FamilyRoomDraft {
  id: string;
  adults: number;
}

export interface FamilyDraft {
  id: string;
  name: string;
  /** False while the name still follows the customer ("Mehta family"). */
  named: boolean;
  adults: number;
  children: YoungTraveller[];
  infants: YoungTraveller[];
  /** Empty means the family is not split into rooms yet (it then counts as one room). */
  rooms: FamilyRoomDraft[];
}

export interface RouteStopDraft {
  id: string;
  place: string;
  nights: number;
}

export interface RouteDraft {
  /** Where the trip begins (arrival city or airport). Optional. */
  start: string;
  /** Where the trip ends. Optional; ignored while `endsWhereStarts`. */
  end: string;
  endsWhereStarts: boolean;
  stops: RouteStopDraft[];
}

export const CHILD_MIN_AGE = 2;
export const CHILD_MAX_AGE = 17;
export const INFANT_MAX_AGE = 1;

const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;

/** "Rahul Mehta" → "Mehta family"; an empty customer gives "Family 1". */
export function familyNameFor(customer: string, index = 0): string {
  const last = customer.trim().split(/\s+/).filter((word) => !/^&|and$/i.test(word)).at(-1);
  return index === 0 && last ? `${last.replace(/'s$/i, "")} family` : `Family ${index + 1}`;
}

export function newFamily(customer: string, index: number): FamilyDraft {
  return { id: uid(), name: familyNameFor(customer, index), named: index > 0, adults: 2, children: [], infants: [], rooms: [] };
}

export const defaultYoungBed = (kind: "child" | "infant", age: number | null): OccupantBed =>
  kind === "infant" || (age !== null && age < 5) ? "shares" : "own";

/** The rooms a family books: its split, else one room for everyone. */
export const roomCount = (family: Pick<FamilyDraft, "rooms">) => Math.max(1, family.rooms.length);

export function familyTravellers(family: Pick<FamilyDraft, "adults" | "children" | "infants">) {
  return family.adults + family.children.length + family.infants.length;
}

/** "10 travellers · 2 families · 4 rooms" */
export function partySummary(families: readonly FamilyDraft[]): string {
  const travellers = families.reduce((sum, family) => sum + familyTravellers(family), 0);
  const rooms = families.reduce((sum, family) => sum + roomCount(family), 0);
  return [plural(travellers, "traveller"), plural(families.length, "family", "families"), plural(rooms, "room")].join(" · ");
}

/** "2 adults · 2 children (6, 13) · 1 infant (1)" */
export function familySummary(family: Pick<FamilyDraft, "adults" | "children" | "infants">): string {
  const ages = (list: YoungTraveller[]) => {
    const known = list.map(({ age }) => age).filter((age): age is number => age !== null);
    return known.length ? ` (${known.join(", ")})` : "";
  };
  return [
    plural(family.adults, "adult"),
    family.children.length ? plural(family.children.length, "child", "children") + ages(family.children) : "",
    family.infants.length ? plural(family.infants.length, "infant") + ages(family.infants) : "",
  ].filter(Boolean).join(" · ");
}

/** Split a family into `count` rooms: adults spread from the first room, young travellers keep a valid room. */
export function splitRooms(family: FamilyDraft, count: number): FamilyDraft {
  if (count <= 0) return { ...family, rooms: [], children: family.children.map(unroom), infants: family.infants.map(unroom) };
  const rooms: FamilyRoomDraft[] = Array.from({ length: count }, (_, i) => ({ id: family.rooms[i]?.id ?? uid(), adults: 0 }));
  for (let i = 0; i < family.adults; i++) rooms[i % count].adults++;
  const ids = new Set(rooms.map(({ id }) => id));
  const place = (person: YoungTraveller): YoungTraveller => ({ ...person, roomId: person.roomId && ids.has(person.roomId) ? person.roomId : rooms[0].id });
  return { ...family, rooms, children: family.children.map(place), infants: family.infants.map(place) };
}
function unroom({ roomId, ...person }: YoungTraveller): YoungTraveller {
  return person;
}

/** "Bengaluru → Mysore 2N → Ooty 2N → Kochi 3N → Bengaluru" */
export function routeSummary(route: RouteDraft): string {
  const end = route.endsWhereStarts ? route.start : route.end;
  return [route.start.trim(), ...route.stops.map(({ place, nights }) => `${place.trim() || "…"} ${nights}N`), end.trim()]
    .filter(Boolean).join(" → ");
}

export const routeTotalNights = (route: Pick<RouteDraft, "stops">) =>
  route.stops.reduce((sum, { nights }) => sum + (Number.isInteger(nights) && nights > 0 ? nights : 0), 0);

/** Days follow the route: one per night plus the departure day. Undefined while the route has no stops. */
export const routeDays = (route: Pick<RouteDraft, "stops">) => route.stops.length ? routeTotalNights(route) + 1 : undefined;

/** "7 nights · 8 days" */
export const lengthLabel = (nights: number) => `${plural(nights, "night")} · ${plural(nights + 1, "day")}`;

/** The saved route (`OperationalProposal.route`), trimmed. */
export function toProposalRoute(route: RouteDraft): ProposalRoute {
  return {
    startCity: route.start.trim(),
    endCity: (route.endsWhereStarts ? route.start : route.end).trim(),
    stops: route.stops.map(({ id, place, nights }) => ({ id, city: place.trim(), nights })),
  };
}

/** The route as staff edit it, from a saved proposal's route (used when starting from a package or past proposal). */
export function routeDraftFrom(route: ProposalRoute | undefined, includeDayStops = false): RouteDraft {
  if (!route) return { start: "", end: "", endsWhereStarts: false, stops: [] };
  const stops = route.stops.filter(({ nights }) => includeDayStops || nights > 0).map(({ id, city, nights }) => ({ id: id || uid(), place: city, nights }));
  const same = !!route.startCity.trim() && route.startCity.trim() === route.endCity.trim();
  return { start: route.startCity, end: same ? "" : route.endCity, endsWhereStarts: same, stops };
}

/** The proposal destination from the route: the stops in order, repeats merged ("Mysore → Ooty → Kochi"). */
export function routeDestination(route: Pick<RouteDraft, "stops">): string {
  return route.stops.map(({ place }) => place.trim()).filter((place, i, all) => place && place !== all[i - 1]).join(" → ");
}

/**
 * Itinerary days from the route: Day 1–2 Mysore, Day 3–4 Ooty … then the departure day at the end point.
 * Titles name the travel ("Bengaluru → Mysore") on days that change place. `existing` keeps a package's
 * or past proposal's day content by position; only the place (and an empty title) change.
 */
export function daysFromRoute(route: RouteDraft, existing: readonly PlannerDay[] = []): PlannerDay[] {
  const locations = routeLocations(toProposalRoute(route));
  const start = route.start.trim();
  return locations.map((location, i) => {
    const previous = i === 0 ? start : locations[i - 1];
    const title = previous && previous !== location ? `${previous} → ${location}` : location;
    const day = existing[i];
    return day ? { ...day, location, title: day.title.trim() || title } : { ...newDay(location), title };
  });
}

/** True when the source has content (services, story, photo) on days the route would drop. */
export function routeDropsContent(route: Pick<RouteDraft, "stops">, existing: readonly PlannerDay[]): number {
  const length = routeDays(route) ?? existing.length;
  return existing.slice(length).filter((day) => day.services.length || day.description.trim() || day.image).length;
}

const bedToChildBed = (bed: OccupantBed): "With bed" | "Without bed" => bed === "own" || bed === "extra-bed" ? "With bed" : "Without bed";

/**
 * Families → `l.families`, `l.travellers` and `l.rooms`. Travellers carry no names (family names only).
 * A family that is not split yet gets one room with everyone. Each room keeps every guest's bed (`beds`),
 * which "Find a stay" reads; `childBeds` keeps the older with/without-bed view for E pricing.
 */
export function familiesToParty(families: readonly FamilyDraft[]) {
  const travellers: Traveller[] = [];
  const rooms: AssignedRoom[] = [];
  for (const family of families) {
    const adults = Array.from({ length: family.adults }, (_, i): Traveller =>
      ({ id: `${family.id}-adult-${i + 1}`, name: "", age: 30, category: "Adult", needs: "", familyId: family.id }));
    const young = (kind: "Child" | "Infant", list: YoungTraveller[]) => list.map((person): Traveller & { room?: string; bed: OccupantBed } =>
      ({ id: person.id, name: "", age: person.age ?? -1, category: kind, needs: "", familyId: family.id, room: person.roomId, bed: person.bed }));
    const children = young("Child", family.children);
    const infants = young("Infant", family.infants);
    travellers.push(...adults, ...[...children, ...infants].map(({ room, bed, ...traveller }) => traveller));
    const split = family.rooms.length ? family.rooms : [{ id: `${family.id}-room`, adults: family.adults }];
    let nextAdult = 0;
    for (const room of split) {
      const roomAdults = adults.slice(nextAdult, nextAdult + room.adults);
      nextAdult += room.adults;
      const guests = [...children, ...infants].filter(({ room: id }) => !family.rooms.length || id === room.id);
      const beds: Record<string, OccupantBed> = Object.fromEntries([
        ...roomAdults.map(({ id }) => [id, "own"] as const),
        ...guests.map(({ id, bed }) => [id, bed] as const),
      ]);
      rooms.push({
        id: room.id,
        familyId: family.id,
        travellerIds: [...roomAdults, ...guests].map(({ id }) => id),
        childBeds: Object.fromEntries(guests.filter(({ category }) => category === "Child").map(({ id, bed }) => [id, bedToChildBed(bed)])),
        beds,
      });
    }
  }
  return { families: families.map(({ id, name }) => ({ id, name: name.trim() })), travellers, rooms };
}

/** Families as staff edit them, from a proposal's saved party (a query's party, or a copied proposal). */
export function familiesFromProposal(p: OperationalProposal): FamilyDraft[] {
  const l = details(p);
  const families = l.families?.length ? l.families : [{ id: uid(), name: familyNameFor(p.client) }];
  const known = new Set(families.map(({ id }) => id));
  return families.map((family, i) => {
    // Travellers without a (known) family belong to the first family.
    const members = l.travellers.filter((t) => t.familyId && known.has(t.familyId) ? t.familyId === family.id : i === 0);
    const young = (kind: Traveller["category"]) => members.filter(({ category }) => category === kind)
      .map(({ id, age }): YoungTraveller => ({ id, age: Number.isInteger(age) && age >= 0 ? age : null, bed: defaultYoungBed(kind === "Infant" ? "infant" : "child", age) }));
    return {
      id: family.id,
      name: family.name || familyNameFor(p.client, i),
      named: i > 0 || (!!l.families?.length && family.name !== familyNameFor(p.client, i)),
      adults: members.length ? members.filter(({ category }) => category === "Adult").length : i === 0 ? Math.max(1, p.travelers) : 2,
      children: young("Child"),
      infants: young("Infant"),
      rooms: [],
    };
  });
}

export interface NewProposalForm {
  title: string;
  customer: string;
  email: string;
  countryCode: string;
  phone: string;
  /** Empty while the dates are not fixed. */
  start: string;
  /** Days set by hand; null while they follow the route. */
  days: number | null;
  families: FamilyDraft[];
  route: RouteDraft;
  editMode: "Simple" | "Advanced";
  source: "blank" | "package" | "past";
  sourceId?: string;
}

export type FormErrors = Partial<Record<string, string>>;

/** Inline errors keyed by field: `title`, `email`, `party`, `family.<id>.<field>`, `stop.<id>.<field>`, `route`. */
export function validateForm(form: NewProposalForm, sourceDays: readonly PlannerDay[] = []): FormErrors {
  const errors: FormErrors = {};
  if (!form.title.trim()) errors.title = "Enter a title.";
  if (form.email.trim() && !/^[\w.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(form.email.trim())) errors.email = "Enter an email like name@example.com.";
  if (form.phone.trim() && !/^\d{7,15}$/.test(form.phone.replace(/\D/g, ""))) errors.phone = "Enter a phone number of 7 to 15 digits.";
  if (form.source !== "blank" && !form.sourceId) errors.source = form.source === "package" ? "Choose a package." : "Choose a past proposal.";
  const adults = form.families.reduce((sum, { adults }) => sum + adults, 0);
  if (adults < 1) errors.party = "Add at least one adult.";
  if (familyTravellersTotal(form.families) > 100) errors.party = "A proposal holds up to 100 travellers.";
  for (const family of form.families) {
    const key = `family.${family.id}`;
    if (!family.name.trim()) errors[`${key}.name`] = "Enter a family name.";
    family.children.forEach(({ id, age }) => {
      if (age === null || !Number.isInteger(age)) errors[`${key}.child.${id}`] = "Enter the child's age.";
      else if (age < CHILD_MIN_AGE || age > CHILD_MAX_AGE) errors[`${key}.child.${id}`] = `Children are ${CHILD_MIN_AGE}–${CHILD_MAX_AGE}; add under-2s as infants.`;
    });
    family.infants.forEach(({ id, age }) => {
      if (age === null || !Number.isInteger(age)) errors[`${key}.infant.${id}`] = "Enter the infant's age.";
      else if (age < 0 || age > INFANT_MAX_AGE) errors[`${key}.infant.${id}`] = "Infants are 0 or 1.";
    });
    if (family.rooms.length) {
      const placed = family.rooms.reduce((sum, room) => sum + room.adults, 0);
      if (placed !== family.adults) errors[`${key}.rooms`] = `Place all ${plural(family.adults, "adult")} in rooms (${placed} placed).`;
      family.rooms.forEach((room, i) => {
        // Trip rooms need an adult: the saved room plan (operations.rooms) requires one per room.
        if (room.adults < 1) errors[`${key}.room.${room.id}`] = `Room ${i + 1} needs an adult.`;
      });
    }
  }
  form.route.stops.forEach(({ id, place, nights }) => {
    if (!place.trim()) errors[`stop.${id}.place`] = "Enter a city or place.";
    if (!Number.isInteger(nights) || nights < 1) errors[`stop.${id}.nights`] = "At least 1 night.";
  });
  if (routeTotalNights(form.route) > 59) errors.route = "A route can cover up to 59 nights.";
  if (!form.route.stops.length && form.days !== null && (!Number.isInteger(form.days) || form.days < 1 || form.days > 60)) errors.days = "Choose 1 to 60 days.";
  const dropped = routeDropsContent(form.route, sourceDays);
  if (form.route.stops.length && dropped) errors.route = `The route is shorter than the itinerary you started from: ${plural(dropped, "day")} with content would be dropped. Add nights or start from blank.`;
  return errors;
}

const familyTravellersTotal = (families: readonly FamilyDraft[]) => families.reduce((sum, family) => sum + familyTravellers(family), 0);

/** The route and a hand-set day count disagree: the route wins, staff are told. */
export function daysMismatch(form: Pick<NewProposalForm, "days" | "route">): string | undefined {
  const derived = routeDays(form.route);
  if (derived === undefined || form.days === null || form.days === derived) return undefined;
  return `The route makes ${plural(derived, "day")}, but Days says ${form.days}. The proposal follows the route.`;
}

/**
 * The finished proposal: the base (blank, or a copied package or past proposal) with the form applied.
 * Days come from the route when it has stops, else from the day count. Families replace any copied party.
 */
export function buildProposal(base: OperationalProposal, form: NewProposalForm): OperationalProposal {
  const { families, travellers, rooms } = familiesToParty(form.families);
  const hasRoute = form.route.stops.length > 0;
  const fromSource = form.source !== "blank";
  const days = hasRoute
    ? daysFromRoute(form.route, fromSource ? base.days : [])
    : Array.from({ length: form.days ?? base.days.length }, (_, i) => base.days[i] ?? newDay(base.days.at(-1)?.location ?? ""));
  const l = details(base);
  const contact = { email: form.email.trim(), phone: form.phone.trim() ? `${form.countryCode} ${form.phone.trim()}` : "" };
  const next: OperationalProposal = {
    ...base,
    title: form.title.trim(),
    client: form.customer.trim(),
    start: form.start || base.start,
    editMode: form.editMode,
    days,
    route: hasRoute ? toProposalRoute(form.route) : undefined,
    destination: hasRoute ? routeDestination(form.route) : base.destination,
    l: {
      ...l,
      families,
      party: countParty(travellers),
      ...(contact.email || contact.phone ? { customerContact: contact } : {}),
    },
  };
  return { ...next, ...partyPatch(next, travellers, rooms) };
}
