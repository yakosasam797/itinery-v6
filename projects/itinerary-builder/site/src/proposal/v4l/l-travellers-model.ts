/**
 * V4 · L travellers: headcount first, rooms later (designer feedback 2026-11-27, second round).
 *
 * Staff enter Adults (12 and over) and Children with a direct age (0–11). Rooms are optional ("Rooms not decided
 * yet" is a valid state; Add hotel then suggests rooms from the headcount) and so are families. Every switch is
 * reversible and never adds or drops a person:
 *
 * - Plan rooms splits each group's people into suggested rooms (two adults a room, children with the first rooms);
 *   "Not decided yet" merges them back into one group. Traveller ids are kept, so names, needs and stays survive.
 * - Split into families moves people, it never copies them: the second family takes half of the adults (or, with
 *   rooms planned, every room after the first), and "One group" puts everyone back together.
 *
 * Internally an L party is a K party (`v4k/travellers-model`) plus `roomsPlanned`. While rooms are not planned each
 * group (the whole party, or each family) holds exactly one "pool" room, so K's model writes the proposal as before.
 */
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import { familyNameFor } from "../v4h/new-proposal-model";
import { isVariantQ } from "../variant";
import { partyWordsOf, peopleWords } from "../v4k/party-words";
import {
  applyParty, childAges, isSplit, MAX_ADULTS_PER_ROOM, MAX_CHILDREN_PER_ROOM, partyErrors, partyFromProposal,
  partyTravellers, type KChild, type KFamily, type KParty, type KRoom, type PartyErrors,
} from "../v4k/travellers-model";

export { childAges };
export const MAX_ADULTS = 60;
export const MAX_CHILDREN = 40;

export interface LParty extends KParty {
  /** False while staff have not decided the rooms: each group is one pool of people. */
  roomsPlanned: boolean;
}

/** The proposal flag L saves: absent on older proposals, which always had rooms. */
export interface LProposalTravellers {
  lRoomsPlanned?: boolean;
}

const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;

export function newLParty(adults = 2): LParty {
  return { families: [], rooms: [pool(undefined, Array.from({ length: adults }, () => uid()), [])], roomsPlanned: false };
}

function pool(familyId: string | undefined, adults: string[], children: KChild[], id: string = uid()): KRoom {
  return { id, ...(familyId && { familyId }), adults, children };
}

/** The groups people belong to: each family, or one group while the party is not split. */
export const groupsOf = (party: KParty): (KFamily | undefined)[] => isSplit(party) ? party.families : [undefined];
export const roomsOf = (party: KParty, familyId?: string) => isSplit(party) ? party.rooms.filter((room) => room.familyId === familyId) : party.rooms;

export const adultCount = (party: Pick<KParty, "rooms">) => party.rooms.reduce((n, room) => n + room.adults.length, 0);
export const childList = (party: Pick<KParty, "rooms">) => party.rooms.flatMap((room) => room.children);
export const travellerCount = partyTravellers;

/** The one pool of a group while rooms are not planned (created empty if the family has none). */
function poolOf(party: LParty, familyId?: string): KRoom {
  return roomsOf(party, familyId)[0] ?? pool(familyId, [], []);
}

function withPool(party: LParty, next: KRoom): LParty {
  const exists = party.rooms.some(({ id }) => id === next.id);
  return { ...party, rooms: exists ? party.rooms.map((room) => room.id === next.id ? next : room) : [...party.rooms, next] };
}

/**
 * Set a group's adults while rooms are not planned. Removing takes the last adults first; at least one adult stays
 * in the whole party.
 */
export function setGroupAdults(party: LParty, count: number, familyId?: string): LParty {
  const current = poolOf(party, familyId);
  const others = adultCount(party) - current.adults.length;
  const n = Math.max(others > 0 ? 0 : 1, Math.min(MAX_ADULTS, Math.round(count)));
  const adults = n <= current.adults.length ? current.adults.slice(0, n) : [...current.adults, ...Array.from({ length: n - current.adults.length }, () => uid())];
  return withPool(party, { ...current, adults });
}

/** Set a group's children while rooms are not planned; new children start without an age (staff tap one). */
export function setGroupChildren(party: LParty, count: number, familyId?: string): LParty {
  const current = poolOf(party, familyId);
  const n = Math.max(0, Math.min(MAX_CHILDREN, Math.round(count)));
  const children = n <= current.children.length ? current.children.slice(0, n)
    : [...current.children, ...Array.from({ length: n - current.children.length }, (): KChild => ({ id: uid(), age: null }))];
  return withPool(party, { ...current, children });
}

export function setAge(party: LParty, childId: string, age: number | null): LParty {
  return { ...party, rooms: party.rooms.map((room) => room.children.some(({ id }) => id === childId)
    ? { ...room, children: room.children.map((child) => child.id === childId ? { ...child, age } : child) } : room) };
}

/**
 * Suggested rooms for a group of people — the one rule L uses everywhere (Stay, Add hotel, Plan rooms):
 * two adults a room (⌈adults ÷ 2⌉ rooms; an odd adult gets the last room), and children always sleep with their
 * parents, two a room in turn. A room never starts without an adult. Ids are kept; nobody is added or dropped.
 */
export function suggestRooms(group: Pick<KRoom, "adults" | "children" | "familyId">): KRoom[] {
  const { adults, children, familyId } = group;
  const count = suggestedRoomCount(adults.length, children.length);
  const rooms: KRoom[] = Array.from({ length: count }, () => pool(familyId, [], []));
  const perRoom = Math.max(1, Math.ceil(adults.length / count));
  adults.forEach((id, i) => rooms[Math.min(count - 1, Math.floor(i / perRoom))].adults.push(id));
  // Children fill the rooms in turn, two a room, so a family room keeps them with adults.
  children.forEach((child, i) => rooms[Math.floor(i / 2) % count].children.push(child));
  // A room may not hold more adults than K allows; overflow opens another room (never drops anyone).
  return rooms.flatMap((room) => room.adults.length <= MAX_ADULTS_PER_ROOM ? [room]
    : chunk(room.adults, MAX_ADULTS_PER_ROOM).map((ids, i) => ({ ...room, id: i ? uid() : room.id, adults: ids, children: i ? [] : room.children })));
}

/** ⌈adults ÷ 2⌉ rooms (more only when the children would not fit), never more rooms than adults. */
export function suggestedRoomCount(adults: number, children: number): number {
  const wanted = Math.max(Math.ceil(adults / 2), Math.ceil(children / MAX_CHILDREN_PER_ROOM));
  return Math.max(1, Math.min(Math.max(1, adults), wanted));
}

/** The suggestion, always labelled as one: "Suggested: 2 rooms (2 adults a room)". */
export function roomSuggestionWords(party: LParty): string {
  const n = planRooms({ ...party, roomsPlanned: false }).rooms.length;
  return `Suggested: ${plural(n, "room")} (2 adults a room)`;
}

const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/** "Plan rooms": each group's pool becomes suggested rooms. Already planned: unchanged. */
export function planRooms(party: LParty): LParty {
  if (party.roomsPlanned) return party;
  const rooms = groupsOf(party).flatMap((family) => roomsOf(party, family?.id).flatMap((group) =>
    group.adults.length || group.children.length ? suggestRooms(group) : []));
  return { ...party, rooms: rooms.length ? rooms : [pool(undefined, [uid()], [])], roomsPlanned: true };
}

/** "Rooms not decided yet": every room of a group merges back into one pool; the same people, in the same order. */
export function unplanRooms(party: LParty): LParty {
  const rooms = groupsOf(party).map((family) => {
    const own = roomsOf(party, family?.id);
    return pool(family?.id, own.flatMap(({ adults }) => adults), own.flatMap(({ children }) => children), own[0]?.id);
  });
  return { ...party, rooms, roomsPlanned: false };
}

/**
 * "Split into families" moves people, never copies them. With rooms planned the first family keeps the first room
 * and the second takes the rest (as K). Without rooms the second family takes the second half of the adults; the
 * children stay with the first family until staff move them.
 */
export function splitFamilies(party: LParty, customer: string): LParty {
  if (isSplit(party)) return party;
  const first: KFamily = { id: uid(), name: familyNameFor(customer) };
  const second: KFamily = { id: uid(), name: familyNameFor(customer, 1) };
  if (party.roomsPlanned) {
    // Two or more rooms: the first room is the first family's, the rest the second's.
    if (party.rooms.length > 1)
      return { ...party, families: [first, second], rooms: party.rooms.map((room, i) => ({ ...room, familyId: i === 0 ? first.id : second.id })) };
    // One room: split its people the same way as an unplanned split (half the adults, children stay with the first
    // family), so Family 2 never starts empty. With one adult there is no one to split: Family 2 starts without a room
    // and its empty state says to add a room or move one in.
    const [room] = party.rooms;
    if (!room || room.adults.length < 2) return { ...party, families: [first, second], rooms: party.rooms.map((r) => ({ ...r, familyId: first.id })) };
    const keep = Math.ceil(room.adults.length / 2);
    return {
      ...party,
      families: [first, second],
      rooms: [{ ...room, familyId: first.id, adults: room.adults.slice(0, keep) }, pool(second.id, room.adults.slice(keep), [])],
    };
  }
  const everyone = party.rooms[0] ?? pool(undefined, [uid()], []);
  const keep = Math.ceil(everyone.adults.length / 2);
  return {
    ...party,
    families: [first, second],
    rooms: [
      { ...everyone, familyId: first.id, adults: everyone.adults.slice(0, keep) },
      pool(second.id, everyone.adults.slice(keep), []),
    ],
  };
}

/** "One group": the same people (and rooms, when planned), without family names. */
export function joinFamilies(party: LParty): LParty {
  return isSplit(party) ? oneGroup(party) : party;
}

function oneGroup(party: LParty): LParty {
  const rooms = party.rooms.map(({ familyId: _family, ...room }) => room);
  if (party.roomsPlanned) return { ...party, families: [], rooms };
  return { ...party, families: [], rooms: [pool(undefined, rooms.flatMap(({ adults }) => adults), rooms.flatMap(({ children }) => children), rooms[0]?.id)] };
}

/** A new, empty family (people are added with its steppers, or rooms moved into it). */
export function addLFamily(party: LParty): LParty {
  if (!isSplit(party)) return party;
  const family: KFamily = { id: uid(), name: `Family ${party.families.length + 1}` };
  return { ...party, families: [...party.families, family], rooms: party.roomsPlanned ? party.rooms : [...party.rooms, pool(family.id, [], [])] };
}

/** Remove a family; its people (or rooms) join the first remaining family. Down to one family, back to one group. */
export function removeLFamily(party: LParty, familyId: string): LParty {
  if (!isSplit(party)) return party;
  const families = party.families.filter(({ id }) => id !== familyId);
  const target = families[0].id;
  let rooms = party.rooms.map((room) => room.familyId === familyId ? { ...room, familyId: target } : room);
  if (!party.roomsPlanned) {
    const own = rooms.filter((room) => room.familyId === target);
    rooms = [...rooms.filter((room) => room.familyId !== target),
      pool(target, own.flatMap(({ adults }) => adults), own.flatMap(({ children }) => children), own[0]?.id)];
    rooms = families.flatMap((family) => rooms.filter((room) => room.familyId === family.id));
  }
  const next = { ...party, families, rooms };
  return families.length > 1 ? next : oneGroup(next);
}

/** Move one adult or one child (with their age) to another family while rooms are not planned. */
export function moveTraveller(party: LParty, travellerId: string, familyId: string): LParty {
  if (!isSplit(party) || party.roomsPlanned) return party;
  const from = party.rooms.find((room) => room.adults.includes(travellerId) || room.children.some(({ id }) => id === travellerId));
  const to = poolOf(party, familyId);
  if (!from || from.familyId === familyId) return party;
  const child = from.children.find(({ id }) => id === travellerId);
  const nextFrom = child ? { ...from, children: from.children.filter(({ id }) => id !== travellerId) } : { ...from, adults: from.adults.filter((id) => id !== travellerId) };
  const nextTo = child ? { ...to, children: [...to.children, child] } : { ...to, adults: [...to.adults, travellerId] };
  return withPool(withPool(party, nextFrom), nextTo);
}

/** Headline: "6 travellers", "6 travellers · 2 rooms", "6 travellers · 2 families · rooms not decided". */
export function lPartySummary(party: LParty): string {
  return [plural(travellerCount(party), "traveller"), isSplit(party) && plural(party.families.length, "family", "families"),
    party.roomsPlanned ? plural(party.rooms.length, "room") : "rooms not decided"].filter(Boolean).join(" · ");
}

/** Trip and Overview words: "4 adults · 2 children (4, 9) · rooms not decided". */
export function lPartyWords(party: LParty, infantIds: readonly string[] = []): string {
  const children = childList(party);
  const ages = children.filter(({ id }) => !infantIds.includes(id)).map(({ age }) => age);
  const words = partyWordsOf(adultCount(party), ages, party.roomsPlanned ? party.rooms.length : 0,
    isSplit(party) ? party.families.length : 0, children.length - ages.length);
  return party.roomsPlanned ? words : [words, "rooms not decided"].filter(Boolean).join(" · ");
}

export const groupWords = (rooms: readonly KRoom[]) =>
  peopleWords(rooms.reduce((n, room) => n + room.adults.length, 0), rooms.flatMap((room) => room.children.map(({ age }) => age)));

/** K's checks, minus K's "every family needs a room" (L families need a traveller instead) and with an adult required. */
export function lPartyErrors(party: LParty): PartyErrors {
  const errors = partyErrors(party, isVariantQ() ? 17 : undefined);
  if (!adultCount(party)) errors.party = "Add at least one adult.";
  if (isSplit(party)) for (const family of party.families) {
    const key = `family.${family.id}`;
    if (errors[key]?.startsWith("Add a room")) delete errors[key];
    const people = roomsOf(party, family.id).reduce((n, room) => n + room.adults.length + room.children.length, 0);
    if (!errors[key] && !people) errors[key] = party.roomsPlanned ? "Add a room to this family, or remove it." : "Add a traveller to this family, or remove it.";
  }
  if (party.roomsPlanned && !isVariantQ()) party.rooms.forEach((room, i) => {
    if (!room.adults.length && room.children.length) errors[`room.${room.id}`] = `Room ${i + 1} needs an adult.`;
  });
  return errors;
}

/** Write an L party into a proposal (K's travellers, rooms and families) and whether its rooms are decided. */
export function applyLParty(p: OperationalProposal, party: LParty): OperationalProposal {
  // Empty pools (a family whose people all moved) are not rooms.
  const rooms = party.rooms.filter((room) => room.adults.length || room.children.length);
  const applied = applyParty(p, { families: party.families, rooms: rooms.length ? rooms : party.rooms });
  return { ...applied, lRoomsPlanned: party.roomsPlanned };
}

/** A saved proposal's party as L sees it. Older proposals (no flag) have planned rooms. */
export function lPartyFromProposal(p: Pick<OperationalProposal, "l" | "travelers" | "lRoomsPlanned">): LParty {
  const k = partyFromProposal(p, isVariantQ());
  const planned = p.lRoomsPlanned ?? true;
  const party: LParty = { ...k, roomsPlanned: true };
  return planned ? party : unplanRooms(party);
}

/** Rooms to price a hotel with while rooms are not decided: the suggestion from the headcount. */
export const suggestedParty = (party: LParty): LParty => planRooms(party);
