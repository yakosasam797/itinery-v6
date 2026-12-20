import type { Traveller } from "../l-types";
import type { CustomerFamilyRooms, CustomerStayRoom } from "../v4b/contracts";

// V4 · E only: turn a stay's rooms into what the customer reads under the stay card. Pure: callers pass the
// proposal's families, travellers and rooms, and a `safe` filter for customer copy.

export interface RoomInput {
  travellerIds: string[];
  /** Room type name for this room. Empty uses the stay's room type. */
  type?: string;
  childBeds?: Record<string, "With bed" | "Without bed">;
  familyId?: string;
}

export function customerRoom(room: RoomInput, people: readonly Traveller[], stayType: string, safe: (text: string) => string,
  bedOverride?: Record<string, "With bed" | "Without bed">): CustomerStayRoom | undefined {
  const guests = room.travellerIds.flatMap((id) => people.find((person) => person.id === id) ?? []);
  if (!guests.length) return;
  const count = (category: Traveller["category"]) => guests.filter((person) => person.category === category).length;
  const adults = count("Adult");
  const children = count("Child");
  const infants = count("Infant");
  const withoutBed = guests.filter((person) => person.category === "Child"
    && (bedOverride?.[person.id] ?? room.childBeds?.[person.id]) === "Without bed").length;
  return {
    type: safe(room.type || stayType), adults, children,
    ...(withoutBed && { withoutBed }),
    ...(infants && { infants }),
    ...(adults === 1 && !children && !infants && { single: true }),
  };
}

/** Rooms grouped by family, in the families' order. Families with no room at this stay are left out. */
export function customerFamilyRooms(families: readonly { id: string; name: string }[], rooms: readonly RoomInput[],
  people: readonly Traveller[], stayType: string, safe: (text: string) => string,
  familyOf: (room: RoomInput) => string, bedOverride?: Record<string, "With bed" | "Without bed">,
  nightsOf?: (familyId: string) => number[] | undefined): CustomerFamilyRooms[] {
  return families.flatMap(({ id, name }) => {
    const own = rooms.filter((room) => familyOf(room) === id)
      .flatMap((room) => customerRoom(room, people, stayType, safe, bedOverride) ?? []);
    const nights = nightsOf?.(id);
    return own.length ? [{ familyId: id, name: safe(name), rooms: own, ...(nights?.length && { nights }) }] : [];
  });
}
