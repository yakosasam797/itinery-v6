import type { OperationalProposal, Traveller } from "../l-types";
import type { StayRoomChoice } from "../../supply/engine/types";
import type { OccupantBed } from "../v4g";
import { familiesOf, familyIdOf } from "../v4b/families-model";

export function bedForRoomGuest(room: StayRoomChoice, traveller: Traveller): OccupantBed {
  const explicit = room.beds?.[traveller.id];
  if (explicit) return explicit;
  if (traveller.category === "Adult") return "own";
  if (traveller.category === "Infant") return "shares";
  if (room.childBeds?.[traveller.id]) return room.childBeds[traveller.id] === "With bed" ? "extra-bed" : "cnb";
  return /without bed|shares|no bed/i.test(traveller.needs) ? "cnb" : "extra-bed";
}

export function hotelRoomGroups(p: OperationalProposal, rooms: StayRoomChoice[]) {
  const travellers = new Map(p.l?.travellers.map((traveller) => [traveller.id, traveller]));
  const families = familiesOf(p);
  const groups = new Map<string, { key: string; name: string; ids: string[] }>();
  for (const room of rooms) {
    const familyIds = [...new Set(room.travellerIds.flatMap((id) => {
      const traveller = travellers.get(id);
      return traveller ? [familyIdOf(p, traveller)] : [];
    }))];
    const key = familyIds.length === 1 ? familyIds[0] : familyIds.length ? "shared" : "unassigned";
    const name = key === "shared" ? "Shared rooms" : key === "unassigned" ? "Unassigned rooms"
      : families.find(({ id }) => id === key)?.name || "Other rooms";
    const group = groups.get(key) ?? { key, name, ids: [] };
    group.ids.push(room.id);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function roomOccupancyLabel(guests: Traveller[]) {
  const adults = guests.filter(({ category }) => category === "Adult").length;
  const children = guests.filter(({ category }) => category === "Child");
  const infants = guests.filter(({ category }) => category === "Infant").length;
  const count = (n: number, singular: string, plural = singular + "s") => n === 0 ? "" : `${n} ${n === 1 ? singular : plural}`;
  const ages = children.flatMap(({ age }) => Number.isInteger(age) && age >= 0 ? [age] : []);
  return [
    count(adults, "adult"),
    children.length ? `${count(children.length, "child", "children")}${ages.length ? ` (${ages.join(", ")})` : ""}` : "",
    count(infants, "infant"),
  ].filter(Boolean).join(" · ");
}

/** Moving someone within this hotel preserves their bedding and keeps one room per traveller. */
export function moveHotelRoomGuests(p: OperationalProposal, rooms: StayRoomChoice[], roomId: string, travellerIds: string[]) {
  const travellers = new Map(p.l?.travellers.map((traveller) => [traveller.id, traveller]));
  const room = rooms.find(({ id }) => id === roomId);
  if (!room) return rooms;
  const bedsByTraveller = new Map(rooms.flatMap((candidate) => candidate.travellerIds.flatMap((id) => {
    const guest = travellers.get(id);
    return guest ? [[id, bedForRoomGuest(candidate, guest)] as const] : [];
  })));
  const selected = new Set(travellerIds);
  return rooms.map((candidate) => {
    const current = candidate.id === roomId;
    const guests = current ? travellerIds : candidate.travellerIds.filter((id) => !selected.has(id));
    if (!current && guests.length === candidate.travellerIds.length) return candidate;
    const beds = Object.fromEntries(guests.flatMap((id) => {
      const guest = travellers.get(id);
      return guest ? [[id, bedsByTraveller.get(id) ?? bedForRoomGuest(candidate, guest)]] : [];
    }));
    const childBeds = Object.fromEntries(guests.flatMap((id) => travellers.get(id)?.category === "Child"
      ? [[id, beds[id] === "extra-bed" || beds[id] === "own" ? "With bed" as const : "Without bed" as const]] : []));
    return { ...candidate, travellerIds: guests, childBeds, beds };
  });
}
