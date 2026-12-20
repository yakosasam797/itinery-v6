/**
 * V4 · K travellers: what staff know when an enquiry arrives — rooms, each with adults (12 years and over) and
 * children (up to 11, each with an age). Plain travellers by default (no families); "Split into families" groups
 * rooms under family names, as G does. No beds here: with or without bed is decided in Add hotel from the hotel's
 * rate card (`bedsForCard`), so this model only stores a default bed per guest.
 *
 * `partyToModel` writes the E/G/H proposal model (`l.travellers`, `l.rooms`, `l.families`) so pricing, Add hotel and
 * the customer pages read K proposals exactly as before. Ids are kept, so editing a saved party keeps every traveller
 * that stays (their names, needs, and the stays that already list them).
 */
import { details, partyPatch } from "../l-model";
import type { AssignedRoom, OperationalProposal, Traveller } from "../l-types";
import { uid } from "../model";
import { countParty } from "../v4b/families-model";
import { inAgeBand, type OccupantBed, type RateCardG, type RequestedRoom } from "../v4g";
import { familyNameFor } from "../v4h/new-proposal-model";
import { partyWordsOf, peopleWords } from "./party-words";

export const ADULT_MIN_AGE = 12;
export const CHILD_MAX_AGE = 11;
/** Children aged 0 or 1 are infants on rate cards. */
export const INFANT_MAX_AGE = 1;
export const MAX_ADULTS_PER_ROOM = 8;
export const MAX_CHILDREN_PER_ROOM = 6;
export const MAX_ROOMS = 20;
export const childAges = Array.from({ length: CHILD_MAX_AGE + 1 }, (_, age) => age);

export interface KChild { id: string; age: number | null }

export interface KRoom {
  id: string;
  /** Set only while the party is split into families. */
  familyId?: string;
  /** One id per adult, so a saved traveller keeps its record when the count changes. */
  adults: string[];
  children: KChild[];
}

export interface KFamily { id: string; name: string }

export interface KParty {
  /** Empty = plain travellers (one group, just rooms). */
  families: KFamily[];
  rooms: KRoom[];
}

const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;

export const isSplit = (party: Pick<KParty, "families">) => party.families.length > 1;

export function newRoom(familyId?: string, adults = 2): KRoom {
  return { id: uid(), ...(familyId && { familyId }), adults: Array.from({ length: adults }, () => uid()), children: [] };
}

export function newParty(): KParty {
  return { families: [], rooms: [newRoom()] };
}

export const partyTravellers = (party: Pick<KParty, "rooms">) =>
  party.rooms.reduce((sum, room) => sum + room.adults.length + room.children.length, 0);

/** "6 travellers · 2 rooms", "10 travellers · 2 families · 4 rooms" */
export function partySummary(party: KParty): string {
  return [plural(partyTravellers(party), "traveller"), isSplit(party) && plural(party.families.length, "family", "families"),
    plural(party.rooms.length, "room")].filter(Boolean).join(" · ");
}

/** "2 adults · 2 children (4, 9)"; a child without an age yet shows as "age needed": "2 children (4, age needed)". */
export const roomLine = (room: KRoom): string => peopleWords(room.adults.length, room.children.map(({ age }) => age));

/** Several rooms (a family) in the same words: "4 adults · 2 children (4, 6)". */
export const roomsLine = (rooms: readonly KRoom[]): string =>
  peopleWords(rooms.reduce((n, room) => n + room.adults.length, 0), rooms.flatMap((room) => room.children.map(({ age }) => age)));

/** The whole party for Trip and Overview: "4 adults · 2 children (4, 6) · 2 rooms" (families when split). */
export const partyWords = (party: KParty): string => partyWordsOf(party.rooms.reduce((n, room) => n + room.adults.length, 0),
  party.rooms.flatMap((room) => room.children.map(({ age }) => age)), party.rooms.length, isSplit(party) ? party.families.length : 0);

export function setAdults(room: KRoom, count: number): KRoom {
  const n = Math.max(minAdults(room), Math.min(MAX_ADULTS_PER_ROOM, Math.round(count)));
  return { ...room, adults: n <= room.adults.length ? room.adults.slice(0, n) : [...room.adults, ...Array.from({ length: n - room.adults.length }, () => uid())] };
}

export function setChildren(room: KRoom, count: number): KRoom {
  const n = Math.max(0, Math.min(MAX_CHILDREN_PER_ROOM, Math.round(count)));
  return { ...room, children: n <= room.children.length ? room.children.slice(0, n)
    : [...room.children, ...Array.from({ length: n - room.children.length }, (): KChild => ({ id: uid(), age: null }))] };
}

export const setChildAge = (room: KRoom, childId: string, age: number | null): KRoom =>
  ({ ...room, children: room.children.map((child) => child.id === childId ? { ...child, age } : child) });

/** Rooms of one family (or every room while not split), in order. */
export const roomsOfFamily = (party: KParty, familyId?: string) =>
  isSplit(party) ? party.rooms.filter((room) => room.familyId === familyId) : party.rooms;

/** Add a room after the family's last room (or at the end). */
export function addRoom(party: KParty, familyId?: string): KParty {
  if (party.rooms.length >= MAX_ROOMS) return party;
  const room = newRoom(isSplit(party) ? familyId : undefined);
  const at = isSplit(party) ? party.rooms.map((r) => r.familyId).lastIndexOf(familyId) : -1;
  const rooms = [...party.rooms];
  rooms.splice(at < 0 ? rooms.length : at + 1, 0, room);
  return { ...party, rooms };
}

/** Remove a room. The party keeps one room; while split, a family may be left empty (staff add a room or remove it). */
export function removeRoom(party: KParty, roomId: string): KParty {
  const room = party.rooms.find(({ id }) => id === roomId);
  if (!room || party.rooms.length <= 1) return party;
  return { ...party, rooms: party.rooms.filter(({ id }) => id !== roomId) };
}

export const replaceRoom = (party: KParty, next: KRoom): KParty =>
  ({ ...party, rooms: party.rooms.map((room) => room.id === next.id ? next : room) });

/**
 * "Split into families" only groups the rooms already there; it never adds or removes a traveller. With two or more
 * rooms the first family keeps the first room and the second family takes the rest; with one room the second family
 * starts empty with its own Add room. Staff then move rooms between families (`moveRoom`) and rename them.
 */
export function splitIntoFamilies(party: KParty, customer: string): KParty {
  if (isSplit(party)) return party;
  const first: KFamily = { id: uid(), name: familyNameFor(customer) };
  const second: KFamily = { id: uid(), name: familyNameFor(customer, 1) };
  return {
    families: [first, second],
    rooms: party.rooms.map((room, i) => ({ ...room, familyId: i === 0 ? first.id : second.id })),
  };
}

/** A new, empty family: staff add its rooms or move rooms into it. No traveller is added. */
export function addFamily(party: KParty): KParty {
  if (!isSplit(party)) return party;
  const family: KFamily = { id: uid(), name: `Family ${party.families.length + 1}` };
  return { ...party, families: [...party.families, family] };
}

/** Move a room to another family, after that family's last room. */
export function moveRoom(party: KParty, roomId: string, familyId: string): KParty {
  const room = party.rooms.find(({ id }) => id === roomId);
  if (!isSplit(party) || !room || room.familyId === familyId || !party.families.some(({ id }) => id === familyId)) return party;
  const rest = party.rooms.filter(({ id }) => id !== roomId);
  const at = rest.map((r) => r.familyId).lastIndexOf(familyId);
  const rooms = [...rest];
  rooms.splice(at < 0 ? rooms.length : at + 1, 0, { ...room, familyId });
  return { ...party, rooms };
}

/**
 * Remove a family. Its rooms are never dropped silently: they join the first remaining family. Down to one family,
 * the party goes back to plain travellers.
 */
export function removeFamily(party: KParty, familyId: string): KParty {
  if (!isSplit(party)) return party;
  const families = party.families.filter(({ id }) => id !== familyId);
  const rooms = party.rooms.map((room) => room.familyId === familyId ? { ...room, familyId: families[0].id } : room);
  return families.length > 1 ? { families, rooms } : backToOneGroup({ families, rooms });
}

/** "Back to one group": exactly the same rooms and travellers, without the family names. */
export function backToOneGroup(party: KParty): KParty {
  return { families: [], rooms: party.rooms.map(({ familyId: _family, ...room }) => room) };
}

/** Family names as saved: trimmed. Applied when the form is submitted (typing keeps spaces). */
export const trimNames = (party: KParty): KParty => ({ ...party, families: party.families.map((family) => ({ ...family, name: family.name.trim() })) });

export const renameFamily = (party: KParty, familyId: string, name: string): KParty =>
  ({ ...party, families: party.families.map((family) => family.id === familyId ? { ...family, name } : family) });

export type PartyErrors = Partial<Record<string, string>>;

/** Inline errors: `child.<id>` (age missing), `family.<id>` (name), `party` (whole party). */
export function partyErrors(party: KParty, maxChildAge = CHILD_MAX_AGE): PartyErrors {
  const errors: PartyErrors = {};
  if (!party.rooms.length) errors.party = "Add at least one room.";
  if (partyTravellers(party) > 100) errors.party = "A proposal holds up to 100 travellers.";
  for (const room of party.rooms) {
    for (const child of room.children)
      if (child.age === null || !Number.isInteger(child.age) || child.age < 0 || child.age > maxChildAge) errors[`child.${child.id}`] = "Choose the child's age.";
  }
  if (isSplit(party)) {
    const names = party.families.map(({ name }) => name.trim().toLowerCase());
    party.families.forEach((family, i) => {
      if (!family.name.trim()) errors[`family.${family.id}`] = "Enter a family name.";
      else if (names.indexOf(names[i]) !== i) errors[`family.${family.id}`] = "Give each family a different name.";
      else if (!roomsOfFamily(party, family.id).length) errors[`family.${family.id}`] = "Add a room to this family, or remove it.";
    });
  }
  return errors;
}

/**
 * The default bed before a hotel is chosen: the first two adults in a room take its beds, a third adult an extra bed;
 * a child of 0–1 shares a bed, 2–5 has no bed of their own, 6–11 an extra bed. Add hotel replaces children's beds
 * with what the hotel's rate card prints (`bedsForCard`).
 */
export function defaultBed(kind: "adult" | "child", index: number, age?: number | null): OccupantBed {
  if (kind === "adult") return index < 2 ? "own" : "extra-bed";
  if (age === null || age === undefined) return "extra-bed";
  return age <= INFANT_MAX_AGE ? "shares" : age <= 5 ? "cnb" : "extra-bed";
}

const childBed = (bed: OccupantBed): "With bed" | "Without bed" => bed === "own" || bed === "extra-bed" ? "With bed" : "Without bed";

/**
 * K party → `l.families`, `l.travellers`, `l.rooms`. Plain travellers save no families (one party); split parties
 * save each family and tag its travellers and rooms. `existing` keeps names, needs and adult ages by id.
 */
export function partyToModel(party: KParty, existing: readonly Traveller[] = []) {
  const known = new Map(existing.map((t) => [t.id, t]));
  const split = isSplit(party);
  const travellers: Traveller[] = [];
  const rooms: AssignedRoom[] = [];
  for (const room of party.rooms) {
    const familyId = split ? room.familyId ?? party.families[0].id : undefined;
    const family = familyId ? { familyId } : {};
    const adults = room.adults.map((id): Traveller => {
      const was = known.get(id);
      return { id, name: was?.name ?? "", age: was?.category === "Adult" && was.age >= ADULT_MIN_AGE ? was.age : 30, category: "Adult",
        needs: was?.needs ?? "", ...(was?.relationship && { relationship: was.relationship }), ...family };
    });
    const children = room.children.map((child): Traveller => {
      const was = known.get(child.id);
      const age = child.age ?? -1;
      return { id: child.id, name: was?.name ?? "", age, category: age >= 0 && age <= INFANT_MAX_AGE ? "Infant" : "Child",
        needs: was?.needs ?? "", ...(was?.relationship && { relationship: was.relationship }), ...family };
    });
    travellers.push(...adults, ...children);
    const beds: Record<string, OccupantBed> = Object.fromEntries([
      ...adults.map(({ id }, i) => [id, defaultBed("adult", i)] as const),
      ...room.children.map(({ id, age }) => [id, defaultBed("child", 0, age)] as const),
    ]);
    rooms.push({
      id: room.id, ...family,
      travellerIds: [...adults, ...children].map(({ id }) => id),
      childBeds: Object.fromEntries(children.filter(({ category }) => category === "Child").map(({ id }) => [id, childBed(beds[id])])),
      beds,
    });
  }
  return { families: split ? party.families.map(({ id, name }) => ({ id, name })) : [], travellers, rooms };
}

/** Write a K party into a proposal: travellers, rooms, families and the party size, keeping saved traveller records. */
export function applyParty(p: OperationalProposal, party: KParty): OperationalProposal {
  const l = details(p);
  const { families, travellers, rooms } = partyToModel(party, l.travellers);
  const known = new Map((l.families ?? []).map((family) => [family.id, family]));
  const next: OperationalProposal = {
    ...p,
    l: { ...l, families: families.map((family) => ({ ...known.get(family.id), ...family })), party: countParty(travellers) },
  };
  return { ...next, ...partyPatch(next, travellers, rooms) };
}

/** A proposal's saved party as K rooms. Travellers in no room join their family's first room (or a new one). */
export function partyFromProposal(p: Pick<OperationalProposal, "l" | "travelers">, preserveCategory = false): KParty {
  const l = p.l;
  const travellers = l?.travellers ?? [];
  const families: KFamily[] = (l?.families?.length ?? 0) > 1 ? l!.families!.map(({ id, name }) => ({ id, name })) : [];
  const split = families.length > 1;
  const familyOf = (record: { familyId?: string }) => split ? (record.familyId && families.some(({ id }) => id === record.familyId) ? record.familyId : families[0].id) : undefined;
  const byId = new Map(travellers.map((t) => [t.id, t]));
  const placed = new Set<string>();
  const toRoom = (id: string, familyId: string | undefined, ids: readonly string[]): KRoom => {
    const people = ids.flatMap((tid) => byId.get(tid) ?? []).filter((t) => !placed.has(t.id));
    people.forEach((t) => placed.add(t.id));
    // A saved "child" of 12 or more counts as an adult here (K: adults are 12 and over).
    const isAdult = (t: Traveller) => t.category === "Adult" || (!preserveCategory && Number.isInteger(t.age) && t.age > CHILD_MAX_AGE);
    return {
      id, ...(familyId && { familyId }),
      adults: people.filter(isAdult).map((t) => t.id),
      children: people.filter((t) => !isAdult(t)).map((t) => ({ id: t.id, age: Number.isInteger(t.age) && t.age >= 0 ? t.age : null })),
    };
  };
  const rooms: KRoom[] = (l?.rooms ?? []).map((room) => toRoom(room.id, familyOf(room), room.travellerIds));
  const leftover = travellers.filter((t) => !placed.has(t.id));
  for (const t of leftover) {
    if (placed.has(t.id)) continue;
    const familyId = familyOf(t);
    const target = rooms.find((room) => room.familyId === familyId);
    const same = leftover.filter((other) => familyOf(other) === familyId).map(({ id }) => id);
    if (target) {
      const extra = toRoom(target.id, familyId, same);
      target.adults.push(...extra.adults);
      target.children.push(...extra.children);
    } else rooms.push(toRoom(`room-${familyId ?? "party"}`, familyId, same));
  }
  const used = rooms.filter((room) => room.adults.length || room.children.length);
  if (!used.length) return { families, rooms: [newRoomFor(families[0]?.id, Math.max(1, Math.min(MAX_ADULTS_PER_ROOM, p.travelers || 2)))] };
  // A saved children-only room (E allowed one) stays as it is; new rooms always start with adults.
  return { families, rooms: used };
}
/** A first room for a proposal with no traveller records yet. Ids are fixed so re-reading the proposal gives the same room. */
const newRoomFor = (familyId: string | undefined, adults: number): KRoom =>
  ({ id: `room-${familyId ?? "party"}`, ...(familyId && { familyId }), adults: Array.from({ length: adults }, (_, i) => `adult-${i + 1}`), children: [] });

/** The least adults a room's stepper allows: 1, or 0 for a saved children-only room. */
export const minAdults = (room: KRoom) => room.adults.length === 0 && room.children.length > 0 ? 0 : 1;

/**
 * Add hotel (K): children's beds follow the hotel's rate card. A child whose age a no-bed or complimentary rule
 * covers takes no bed; otherwise a child who prints under an extra-bed rule takes an extra bed. Adults keep their bed.
 */
export function bedsForCard(rooms: readonly RequestedRoom[], card: Pick<RateCardG, "supplements"> | undefined): RequestedRoom[] {
  if (!card) return [...rooms];
  const covers = (kinds: string[], age: number, bed: (b: string) => boolean) => card.supplements.some((s) =>
    kinds.includes(s.kind) && bed(s.bed) && (!s.ageBand || inAgeBand(age, s.ageBand)));
  return rooms.map((room) => ({
    ...room,
    occupants: room.occupants.map((o) => {
      if (o.category === "adult" || o.age === undefined) return o;
      if (o.category === "infant") return { ...o, bed: "shares" as const };
      if (covers(["cnb", "complimentary-child"], o.age, (b) => b === "no-bed" || b === "unspecified")) return { ...o, bed: "cnb" as const };
      if (covers(["extra-bed", "extra-mattress", "extra-child"], o.age, (b) => b !== "no-bed")) return { ...o, bed: "extra-bed" as const };
      return o;
    }),
  }));
}

const bedWords: Record<OccupantBed, string> = { own: "own bed", "extra-bed": "extra bed", cnb: "no bed", shares: "shares a bed" };

/**
 * Add hotel (K): what each child gets, so the rate card's decision is visible before the stay is added.
 * "Child 6 · no bed (rate card)", or "(default)" for a hotel with no rate card. Ages ascending.
 */
export function childBedLines(rooms: readonly RequestedRoom[], fromCard: boolean): string[] {
  return rooms.flatMap(({ occupants }) => occupants)
    .filter((o) => o.category !== "adult" && o.age !== undefined)
    .sort((a, b) => (a.age ?? 0) - (b.age ?? 0))
    .map((o) => `Child ${o.age} · ${bedWords[o.bed]} (${fromCard ? "rate card" : "default"})`);
}
